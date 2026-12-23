"""글을 쓰고 고칠 때 모델에 함께 알려 주는 것. 앞 스테이지가 남긴 파일에서 읽는다."""

from __future__ import annotations

from dataclasses import dataclass

from app.formats import get_format_registry
from app.formats.schema import FormatSpec, LengthPlan
from app.pipeline.base import StageInput
from app.utils.file_manager import FileManager

NO_REFERENCES = "참고자료 없음"
NO_KEYWORDS = "키워드 없음"


@dataclass(frozen=True)
class ArticleBrief:
    topic: str
    title: str
    category: str
    seo_keywords: list[str]
    references: str
    format_spec: FormatSpec
    plan: LengthPlan

    @property
    def keywords_text(self) -> str:
        return ", ".join(self.seo_keywords) or NO_KEYWORDS

    @classmethod
    def load(cls, files: FileManager, stage_input: StageInput) -> ArticleBrief:
        meta = files.read_json(stage_input.slug, "meta.json") or {}
        references = files.read_json(stage_input.slug, "references.json") or []
        format_spec = get_format_registry().get(meta.get("format_id", stage_input.format_id))
        return cls(
            topic=stage_input.topic,
            title=meta.get("title", stage_input.topic),
            category=meta.get("category", ""),
            seo_keywords=meta.get("seo_keywords", []),
            references="\n".join(
                f"- [{r.get('title', 'N/A')}]({r.get('url', '')}): {r.get('summary', '')}"
                for r in references
            )
            or NO_REFERENCES,
            format_spec=format_spec,
            plan=format_spec.plan(stage_input.length),
        )
