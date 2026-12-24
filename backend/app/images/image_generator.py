import asyncio
import json
import re
from typing import Any

from app.claude.client import ClaudeClient
from app.claude.prompts.image_generator import ImageGeneratorPrompt
from app.claude.prompts.image_planner import ImagePlannerPrompt
from app.config import settings
from app.images.svg_sanitizer import InvalidSvgError, extract_svg
from app.utils.drafts import Drafts
from app.utils.file_manager import FileManager
from app.utils.logger import get_logger

logger = get_logger(__name__)

MAX_NAME_LENGTH = 60
_NOT_IN_NAME = re.compile(r"[^a-z0-9]+")


class ImageGenerator:
    """본문에 넣을 그림을 만든다. 모델은 SVG 글자만 돌려주고 파일은 서버가 쓴다."""

    def __init__(self, claude: ClaudeClient, file_manager: FileManager) -> None:
        self._claude = claude
        self._fm = file_manager
        self._planner = ImagePlannerPrompt()
        self._gen_prompt = ImageGeneratorPrompt()
        self._timeout = settings.image_generation_timeout

    async def plan_images(
        self, slug: str, content: str, topic: str, *, drafts: Drafts, max_images: int
    ) -> list[dict[str, Any]]:
        prompt = self._planner.render(content=content, topic=topic, max_images=max_images)
        if saved := drafts.find(prompt):
            images = json.loads(saved)
        else:
            response = await self._claude.run_json(
                prompt, timeout=self._timeout, list_key="images"
            )
            images = response.get("images", [])
            drafts.keep(prompt, json.dumps(images, ensure_ascii=False))
        plan: list[dict[str, Any]] = []
        for spec in images[:max_images]:
            taken = {item["filename"] for item in plan}
            plan.append({**spec, "filename": _file_name(str(spec.get("filename", "")), taken)})
        self._fm.write_json(slug, "image_plan.json", plan)
        logger.info("이미지 계획 수립: %d장 (%s)", len(plan), slug)
        return plan

    async def generate_image(
        self, slug: str, spec: dict[str, Any], topic: str, *, drafts: Drafts
    ) -> dict[str, Any]:
        filename = spec["filename"]
        result = {
            "filename": filename,
            "type": spec.get("type", "svg"),
            "alt": spec.get("alt", ""),
            "insert_after_heading": spec.get("insert_after_heading", ""),
        }
        prompt = self._gen_prompt.render(
            image_type=result["type"], description=spec.get("description", ""), topic=topic
        )
        try:
            svg = drafts.find(prompt)
            if svg is None:
                response = await self._claude.run(prompt, timeout=self._timeout)
                svg = extract_svg(response.text)
                drafts.keep(prompt, svg)
        except (RuntimeError, InvalidSvgError) as e:
            logger.warning("이미지 생성 실패 (%s): %s", filename, e)
            return {**result, "success": False, "error": str(e)}

        (self._fm.make_images_dir(slug) / filename).write_text(svg, encoding="utf-8")
        logger.info("이미지 생성 성공: %s", filename)
        return {**result, "success": True}

    async def generate_all(
        self, slug: str, content: str, topic: str, *, drafts: Drafts, max_images: int
    ) -> list[dict[str, Any]]:
        plan = await self.plan_images(
            slug, content, topic, drafts=drafts, max_images=max_images
        )
        if not plan:
            logger.info("이미지 계획 없음 — 건너뜀")
            return []

        results = await asyncio.gather(
            *(self.generate_image(slug, spec, topic, drafts=drafts) for spec in plan)
        )
        self._fm.write_json(slug, "image_results.json", list(results))
        succeeded = sum(1 for r in results if r["success"])
        logger.info("이미지 생성 완료: %d/%d 성공 (%s)", succeeded, len(results), slug)
        return list(results)


def _file_name(proposed: str, taken: set[str]) -> str:
    """모델이 정한 이름은 검색에 도움이 되므로 살리되, 경로나 다른 확장자는 받지 않는다."""
    stem = proposed.replace("\\", "/").rsplit("/", 1)[-1].rsplit(".", 1)[0].lower()
    stem = _NOT_IN_NAME.sub("-", stem)[:MAX_NAME_LENGTH].strip("-") or "figure"
    name, number = f"{stem}.svg", 1
    while name in taken:
        number += 1
        name = f"{stem}-{number}.svg"
    return name
