from __future__ import annotations

import json
from typing import Any

from app.claude.prompts.base import PromptTemplate
from app.formats.schema import FormatSpec, LengthPlan


class OutlinerPrompt(PromptTemplate):
    def render(
        self,
        *,
        topic: str,
        title: str,
        category: str,
        target_audience: str,
        references: str,
        seo_keywords: str,
        format_spec: FormatSpec,
        plan: LengthPlan,
        feedback: str = "",
        previous_outline: dict[str, Any] | None = None,
    ) -> str:
        format_block = self._format_block(format_spec, plan)

        section_min, section_max = plan.sections.min, plan.sections.max
        char_min, char_max = plan.chars

        revision_block = ""
        if feedback and previous_outline:
            prev_json = json.dumps(previous_outline, ensure_ascii=False, indent=2)
            revision_block = f"""
[REVISION REQUEST]
이전 아웃라인에 대해 사용자가 수정을 요청했습니다. 피드백을 반영하여 아웃라인을 개선하세요.

사용자 피드백: {feedback}

이전 아웃라인:
{prev_json}
"""

        return f"""[CONTEXT]
당신은 기술 블로그 자동화 시스템의 Outliner 에이전트입니다.
주어진 주제와 참고자료를 바탕으로 블로그 글의 상세 아웃라인을 생성합니다.

{format_block}

{revision_block}

[RULES]
- 섹션 수: {section_min}~{section_max}개
- 총 분량: {char_min:,}~{char_max:,}자 목표
- 각 섹션에 다룰 핵심 포인트 3~5개
- 대섹션 제목: 첫 번째 SEO 키워드나 그 변형에 독자의 검색 의도를 더합니다
- 들어가며와 마치며를 뺀 제목의 절반 이상에 키워드를 넣되, 되풀이가 어색하면 뺍니다
  예: "2. 에이전틱 RAG란? 정의와 작동 원리"
- 참고자료 URL을 관련 섹션에 매핑
- FAQ 섹션 제외
- 참고 자료 목록 섹션 제외

[GOAL]
아래 주제와 참고자료를 분석하여 블로그 글의 상세 아웃라인을 JSON으로 생성하세요.

[OUTPUT FORMAT]
{{
  "outline": [
    {{
      "section_number": 1,
      "heading": "1. 들어가며",
      "key_points": ["핵심 포인트 1", "핵심 포인트 2", "핵심 포인트 3"],
      "estimated_words": 500,
      "reference_urls": ["https://참고자료-url"]
    }}
  ],
  "total_sections": {section_min},
  "estimated_total_words": {char_min},
  "approach": "설명형 | 비교분석형 | 튜토리얼형 | 사례분석형"
}}

[TOPIC]
제목: {title}
주제: {topic}
카테고리: {category}
대상 독자: {target_audience}

[SEO KEYWORDS]
{seo_keywords}

[REFERENCES]
{references}

[REQUEST]
위 주제와 참고자료를 바탕으로 블로그 글의 아웃라인을 생성하세요.
반드시 위 형식의 JSON만 응답하세요. 다른 텍스트는 포함하지 마세요."""
