"""자료를 찾는 갈래. 화면과 실패 사유에 쓰는 이름을 여기서만 정한다."""

from dataclasses import dataclass


@dataclass(frozen=True)
class ResearchSource:
    id: str
    label: str
    description: str


RESEARCH_SOURCES = (
    ResearchSource("official", "공식 문서", "공식 가이드 · 논문 · 표준 문서"),
    ResearchSource("github", "GitHub", "구현 프로젝트와 예제 코드"),
    ResearchSource("blog_en", "영문 블로그", "해외 기술 블로그"),
    ResearchSource("blog_kr", "국내 블로그", "한국어 기술 블로그"),
)

_LABELS = {source.id: source.label for source in RESEARCH_SOURCES}


def source_label(source_id: str) -> str:
    return _LABELS.get(source_id, source_id)
