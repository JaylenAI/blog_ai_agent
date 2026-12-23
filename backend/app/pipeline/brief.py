"""글을 쓰고 고칠 때 모델에 함께 알려 주는 것. 앞 스테이지가 남긴 파일에서 읽는다."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.formats import get_format_registry
from app.formats.schema import FormatSpec, LengthPlan
from app.pipeline.base import StageInput
from app.utils.file_manager import META_FILE, REFERENCES_FILE, FileManager

NO_REFERENCES = "참고자료 없음"
NO_KEYWORDS = "키워드 없음"


def reference_list(rows: list[dict[str, Any]]) -> str:
    lines = (
        f"- [{row.get('title', 'N/A')}]({row.get('url', '')}): {row.get('summary', '')}"
        for row in rows
    )
    return "\n".join(lines) or NO_REFERENCES


def keyword_list(keywords: list[str]) -> str:
    return ", ".join(keywords) or NO_KEYWORDS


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
        return keyword_list(self.seo_keywords)

    @classmethod
    def load(cls, files: FileManager, stage_input: StageInput) -> ArticleBrief:
        meta = files.read_object(stage_input.slug, META_FILE)
        references = files.read_rows(stage_input.slug, REFERENCES_FILE)
        format_spec = get_format_registry().get(meta.get("format_id", stage_input.format_id))
        return cls(
            topic=stage_input.topic,
            title=meta.get("title", stage_input.topic),
            category=meta.get("category", ""),
            seo_keywords=meta.get("seo_keywords", []),
            references=reference_list(references),
            format_spec=format_spec,
            plan=format_spec.plan(stage_input.length),
        )
