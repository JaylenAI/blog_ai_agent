from __future__ import annotations

from app.claude.client import ClaudeClient
from app.claude.prompts.generator import GeneratorPrompt
from app.images.image_generator import ImageGenerator
from app.images.playwright_renderer import render_thumbnail
from app.pipeline.base import PipelineEvent, ProgressCallback, Stage, StageInput, StageOutput
from app.pipeline.brief import ArticleBrief
from app.pipeline.stages.section_writer import SectionWriter
from app.publishers.drawings import find_diagrams
from app.services.user_settings import UserSettings
from app.utils.drafts import Drafts
from app.utils.file_manager import CONTENT_FILE, FileManager
from app.utils.logger import get_logger
from app.utils.markdown import strip_wrapping_code_fence

logger = get_logger(__name__)

# 분류를 정하지 않은 글의 대표 그림에 적는 말
DEFAULT_CATEGORY = "Tech Blog"


class GeneratorStage(Stage):
    def __init__(
        self,
        claude: ClaudeClient,
        file_manager: FileManager,
        user_settings: UserSettings | None = None,
    ) -> None:
        self._fm = file_manager
        self._user_settings = user_settings or UserSettings()
        self._writer = SectionWriter(claude, GeneratorPrompt())
        self._image_gen = ImageGenerator(claude, file_manager)

    @property
    def name(self) -> str:
        return "generator"

    async def execute(
        self,
        stage_input: StageInput,
        on_progress: ProgressCallback | None = None,
    ) -> StageOutput:
        brief = ArticleBrief.load(self._fm, stage_input)
        outline_data = self._fm.read_json(stage_input.slug, "outline.json") or {}

        outline = outline_data.get("outline", [])
        if not outline:
            return StageOutput(
                stage_name=self.name,
                success=False,
                error="아웃라인이 없습니다 (outline.json 확인 필요)",
            )

        outline_text = "\n".join(
            f"## {s.get('heading', '')}\n"
            + "\n".join(f"  - {p}" for p in s.get("key_points", []))
            for s in outline
        )

        total = len(outline)
        options = self._user_settings.general
        profile = self._user_settings.profile
        persona = self._user_settings.persona

        self._emit(on_progress, f"본문 작성 시작 (총 {total}개 섹션)", {
            "total_sections": total, "completed_sections": 0,
        })

        drafts = Drafts(self._fm, stage_input.slug)
        sections: list[str] = []
        for i, section in enumerate(outline):
            heading = section.get("heading", f"섹션 {i + 1}")
            self._emit(on_progress, f"섹션 {i + 1}/{total} 작성 중: {heading}", {
                "total_sections": total,
                "completed_sections": i,
                "current_section": i + 1,
                "section_heading": heading,
                "status": "writing",
            })

            result = await self._writer.write_section(
                topic=brief.topic,
                title=brief.title,
                section=section,
                section_number=i + 1,
                total_sections=total,
                previous_sections=sections[-3:],
                references=brief.references,
                seo_keywords=brief.keywords_text,
                format_spec=brief.format_spec,
                full_outline=outline_text,
                drafts=drafts,
                plan=brief.plan,
                persona=persona,
            )

            if not result.success:
                return StageOutput(
                    stage_name=self.name,
                    success=False,
                    error=f"섹션 {i + 1}/{total} 「{result.heading}」 작성 실패: {result.error}",
                )

            sections.append(result.content)

            done = "이어 씀" if result.reused else "완료"
            self._emit(on_progress, f"섹션 {i + 1}/{total} {done}: {result.heading}", {
                "total_sections": total,
                "completed_sections": i + 1,
                "section_heading": result.heading,
                "section_char_count": result.char_count,
                "reused": result.reused,
            })

        content = strip_wrapping_code_fence("\n\n".join(sections)).strip()
        # 다시 만드는 글이면 앞 본문을 버전으로 남긴다.
        self._fm.replace_content(stage_input.slug, content)

        char_count = len(content)
        section_count = content.count("## ")

        diagrams = find_diagrams(content)

        image_results: list[dict] = []
        if options.image_generation_enabled and options.max_images_per_article > 0:
            self._emit(on_progress, "이미지 생성 중...", {
                "total_sections": total, "completed_sections": total,
            })
            try:
                image_results = await self._image_gen.generate_all(
                    stage_input.slug,
                    content,
                    stage_input.topic,
                    drafts=drafts,
                    max_images=options.max_images_per_article,
                )
                successful = [r for r in image_results if r.get("success")]
                if successful:
                    # 그림을 그리는 동안 사람이 본문을 고쳤으면 고친 본문에 넣는다.
                    latest = self._fm.read_text(stage_input.slug, CONTENT_FILE) or content
                    content = _insert_image_references(latest, successful)
                    self._fm.write_text(stage_input.slug, CONTENT_FILE, content)
            except Exception as e:
                logger.warning("이미지 생성 실패 (본문은 유지): %s", e)

        image_count = sum(1 for r in image_results if r.get("success"))

        thumbnail_path = ""
        try:
            thumb_output = self._fm.make_images_dir(stage_input.slug) / "thumbnail.png"
            subtitle = brief.topic if brief.title != brief.topic else ""
            ok = await render_thumbnail(
                thumb_output,
                title=brief.title,
                category=brief.category or DEFAULT_CATEGORY,
                subtitle=subtitle,
                author=profile.author,
                blog_name=profile.blog_name,
            )
            if ok:
                thumbnail_path = f"{stage_input.slug}/images/thumbnail.png"
        except Exception as e:
            logger.warning("썸네일 생성 실패 (본문은 유지): %s", e)

        drafts.clear()
        logger.info(
            "Generator 완료: %d자, %d개 섹션, %d개 다이어그램, %d개 이미지",
            char_count, section_count, len(diagrams), image_count,
        )

        return StageOutput(
            stage_name=self.name,
            success=True,
            data={
                "content_path": f"{stage_input.slug}/{CONTENT_FILE}",
                "word_count": char_count,
                "section_count": section_count,
                "diagram_count": len(diagrams),
                "image_count": image_count,
                "thumbnail_path": thumbnail_path,
            },
        )

    def _emit(
        self,
        on_progress: ProgressCallback | None,
        message: str,
        data: dict,
    ) -> None:
        if on_progress:
            on_progress(PipelineEvent(
                event_type="stage_progress",
                stage=self.name,
                message=message,
                data=data,
            ))


def _insert_image_references(content: str, image_results: list[dict]) -> str:
    used_positions: set[int] = set()

    for img in image_results:
        alt = img.get("alt", img["filename"])
        ref = f"\n![{alt}](images/{img['filename']})\n"

        heading = img.get("insert_after_heading", "")
        inserted = False

        if heading:
            search_start = 0
            while True:
                idx = content.find(heading, search_start)
                if idx == -1:
                    break
                if idx in used_positions:
                    search_start = idx + len(heading)
                    continue
                used_positions.add(idx)
                end_of_heading = idx + len(heading)
                next_newline = content.find("\n", end_of_heading)
                if next_newline != -1:
                    para_end = content.find("\n\n", next_newline + 1)
                    insert_pos = para_end if para_end != -1 else next_newline
                    content = content[:insert_pos] + "\n" + ref + content[insert_pos:]
                else:
                    content = content + ref
                inserted = True
                break

        if not inserted:
            last_heading = content.rfind("\n## ")
            if last_heading != -1:
                para_end = content.find("\n\n", last_heading)
                if para_end != -1:
                    content = content[:para_end] + "\n" + ref + content[para_end:]
                else:
                    content = content + ref
            else:
                content = content + ref

    return content
