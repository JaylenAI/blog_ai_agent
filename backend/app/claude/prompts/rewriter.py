from __future__ import annotations

from app.claude.prompts.base import PromptTemplate
from app.formats.schema import FormatSpec


class RewriterPrompt(PromptTemplate):
    """검증에 걸린 섹션 하나를 고쳐 쓰게 한다."""

    def render(self, **kwargs: str) -> str:
        format_spec: FormatSpec = kwargs["format_spec"]
        return f"""[CONTEXT]
당신은 기술 블로그의 편집 에이전트(Rewriter)입니다.
이미 완성된 글에서 품질 검증에 걸린 섹션 하나만 고쳐 씁니다.

[FORMAT: {format_spec.name} ({format_spec.id})]
{format_spec.prompt_instructions}

[STYLE RULES]
- 톤: 격식체 100% (~합니다, ~입니다)
- 표: 반드시 HTML <table> 태그 사용 (마크다운 파이프 표기 금지)
- 이 섹션 분량: 약 {kwargs["target_chars"]}자 (지금 {kwargs["current_chars"]}자)
{self._persona_block(kwargs.get("persona"))}
[TOPIC]
제목: {kwargs["title"]}
주제: {kwargs["topic"]}

[SECTION ORDER (참고용)]
{kwargs["headings"]}

[REFERENCES]
{kwargs["references"]}

[SEO KEYWORDS]
{kwargs["seo_keywords"]}

[FINDINGS]
{kwargs["findings"]}

[SECTION]
{kwargs["section"]}

[REQUEST]
위 [SECTION] 을 [FINDINGS] 가 풀리도록 고쳐 쓰세요. 이 섹션과 상관없는 지적은 무시하세요.
- 첫 줄의 ## 소제목은 글자 하나 바꾸지 않습니다
- 코드 블록과 이미지(![...](...))는 빼거나 새로 넣지 않고 있던 자리에 그대로 둡니다
- 수치와 출처는 [REFERENCES] 나 원문에 있는 것만 씁니다. 지어내지 않습니다
- 지적받지 않은 문장은 되도록 그대로 둡니다

고친 섹션의 마크다운만 출력하세요. 설명이나 바뀐 점 목록을 붙이지 마세요.
전체를 ```markdown ... ``` 같은 코드펜스로 감싸지 마세요."""
