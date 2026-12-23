"""발행하기 전에 사람이 직접 확인하는 것. 규칙이나 모델이 잴 수 있는 것은 여기 두지 않는다."""

from dataclasses import dataclass


@dataclass(frozen=True)
class PublishCheck:
    id: str
    label: str
    hint: str


PUBLISH_CHECKLIST = (
    PublishCheck("read", "처음부터 끝까지 읽어 봤습니다", "어색한 문장은 기계가 놓칩니다"),
    PublishCheck("facts", "수치와 날짜, 버전이 맞습니다", "자료 탭의 원문과 견주어 보세요"),
    PublishCheck("code", "명령과 예제 코드가 맞습니다", "자주 바뀌는 설치 방법을 먼저 보세요"),
    PublishCheck("figures", "그림과 표가 설명과 맞습니다", "깨진 그림이나 빈 칸이 없는지 보세요"),
    PublishCheck("title", "제목과 태그가 글에 어울립니다", "검색한 사람이 고를 제목인지 보세요"),
    PublishCheck("private", "공개하면 안 되는 내용이 없습니다", "이름, 키, 사내 주소를 살펴보세요"),
)
