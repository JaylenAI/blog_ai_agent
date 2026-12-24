from __future__ import annotations

from abc import abstractmethod

from app.claude.prompts.base import FINISHED_NOTE, LENGTH_NOTE, PromptTemplate
from app.formats.schema import FormatSpec
from app.schemas.settings import BrandPersona


class SectionEditPrompt(PromptTemplate):
    """완성된 글의 섹션 하나를 고쳐 쓰게 한다. 무엇을 어디까지 고칠지는 아래 두 갈래가 정한다."""

    @property
    @abstractmethod
    def purpose(self) -> str: ...

    @property
    @abstractmethod
    def notes_title(self) -> str: ...

    @property
    @abstractmethod
    def rules(self) -> str: ...

    @abstractmethod
    def length_rule(self, current_chars: str, target_chars: str) -> str: ...

    def render(
        self,
        *,
        topic: str,
        title: str,
        headings: str,
        section: str,
        notes: str,
        references: str,
        seo_keywords: str,
        current_chars: str,
        target_chars: str,
        format_spec: FormatSpec,
        persona: BrandPersona | None = None,
    ) -> str:
        return f"""[CONTEXT]
당신은 기술 블로그의 편집 에이전트(Rewriter)입니다.
{self.purpose}

[FORMAT: {format_spec.name} ({format_spec.id})]
{format_spec.prompt_instructions}

[STYLE RULES]
- 톤: 격식체 100% (~합니다, ~입니다)
- 표: 반드시 HTML <table> 태그 사용 (마크다운 파이프 표기 금지)
- 이 섹션 분량: {self.length_rule(current_chars, target_chars)}. {LENGTH_NOTE}
- {FINISHED_NOTE}
{self._persona_block(persona)}
[TOPIC]
제목: {title}
주제: {topic}

[SECTION ORDER (참고용)]
{headings}

[REFERENCES]
{references}

[SEO KEYWORDS]
{seo_keywords}

[{self.notes_title}]
{notes}

[SECTION]
{section}

[REQUEST]
{self.rules}

고친 섹션의 마크다운만 출력하세요. 설명이나 바뀐 점 목록을 붙이지 마세요.
전체를 ```markdown ... ``` 같은 코드펜스로 감싸지 마세요."""


class RewriterPrompt(SectionEditPrompt):
    """검증에 걸린 섹션을 스스로 고친다. 사람이 보기 전이라 뼈대는 건드리지 않는다."""

    purpose = "이미 완성된 글에서 품질 검증에 걸린 섹션 하나만 고쳐 씁니다."
    notes_title = "FINDINGS"
    rules = """위 [SECTION] 을 [FINDINGS] 가 풀리도록 고쳐 쓰세요.
- 이 섹션과 상관없는 지적은 무시합니다
- 첫 줄의 ## 소제목은 글자 하나 바꾸지 않습니다
- 코드 블록과 이미지(![...](...))는 빼거나 새로 넣지 않고 있던 자리에 그대로 둡니다
- 수치와 출처는 [REFERENCES] 나 원문에 있는 것만 씁니다. 지어내지 않습니다
- 지적받지 않은 문장은 되도록 그대로 둡니다"""

    def length_rule(self, current_chars: str, target_chars: str) -> str:
        return f"약 {target_chars}자 (지금 {current_chars}자)"


class RevisionPrompt(SectionEditPrompt):
    """검수한 사람이 적은 요청을 반영한다. 소제목과 코드도 요청하면 고친다."""

    purpose = "완성된 글을 검수한 사람이 수정을 요청했습니다. 섹션 하나에 그 요청을 반영합니다."
    notes_title = "CHANGE REQUEST"
    rules = """위 [SECTION] 에 [CHANGE REQUEST] 를 반영해 고쳐 쓰세요.
- 요청이 이 섹션과 상관없으면 [SECTION] 을 글자 하나 바꾸지 말고 그대로 출력합니다
- 섹션은 하나로 둡니다. 첫 줄은 ## 소제목이고, 요청이 있을 때만 소제목을 바꿉니다
- 코드 블록은 요청이 코드를 말할 때만 고칩니다
- 이미지(![...](...))는 새로 넣지 않습니다. 요청이 있을 때만 뺍니다
- 수치와 출처는 [REFERENCES] 나 원문, 요청에 적힌 것만 씁니다. 지어내지 않습니다
- 요청과 상관없는 문장은 그대로 둡니다"""

    def length_rule(self, current_chars: str, target_chars: str) -> str:
        return f"요청이 분량을 말하지 않으면 지금 분량({current_chars}자)을 지킵니다"
