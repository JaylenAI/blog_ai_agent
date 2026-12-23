"""입력값 검사 오류를 화면에 그대로 보여 줄 수 있는 말로 바꾼다."""

from collections.abc import Sequence
from typing import Any

_FIELD_LABELS = {
    "topic": "주제",
    "title": "제목",
    "category": "카테고리",
    "content": "본문",
    "status": "상태",
    "format_id": "글 형식",
    "length": "글 길이",
    "author": "표시 이름",
    "blog_name": "블로그 이름",
    "blog_url": "블로그 주소",
    "avatar_initials": "아바타 이니셜",
    "stage_timeout": "단계별 제한 시간",
    "max_images_per_article": "글당 최대 이미지 수",
    "max_rewrites": "자동 고쳐 쓰기 횟수",
    "log_level": "로그 레벨",
    "article_ids": "글 목록",
    "url": "주소",
    "events": "받을 알림",
    "name": "이름",
    "limit": "한 번에 가져올 개수",
    "page": "페이지",
    "q": "검색어",
    "sort": "정렬",
    "article_id": "글 번호",
    "run_id": "실행 번호",
    "hook_id": "웹훅 번호",
    "version_id": "버전 번호",
    "feedback": "고칠 점",
    "sections": "섹션",
    "tags": "태그",
    "images": "그림을 담는 방식",
    "scheduled_at": "발행 예정일",
    "auto_gate_one": "아웃라인 자동 승인",
    "vault_path": "Obsidian 폴더",
    "auto_save": "자동 저장",
    "frontmatter_tags": "노트 태그",
    "image_generation_enabled": "이미지 생성",
    "writing_style": "문체",
    "tone": "어조",
    "vocabulary_level": "어휘 수준",
    "first_person": "일인칭 사용",
    "emoji_usage": "이모지 사용",
    "target_audience": "읽는 사람",
    "active": "사용 여부",
    "offset": "시작 위치",
    "after": "이어 받을 위치",
    "Last-Event-ID": "이어 받을 위치",
}
# 어느 칸인지 몰라도 되는, 요청의 자리 이름.
_PLACES = {"body", "query", "path", "header"}
_MESSAGES = {
    "missing": "값이 없습니다",
    "greater_than_equal": "{ge} 이상이어야 합니다",
    "less_than_equal": "{le} 이하여야 합니다",
    "string_too_short": "{min_length}자 이상이어야 합니다",
    "string_too_long": "{max_length:,}자까지 쓸 수 있습니다",
    "too_short": "{min_length}개 이상 골라야 합니다",
    "url_parsing": "형식이 올바르지 않습니다",
    "url_scheme": "http 나 https 주소만 쓸 수 있습니다",
    "too_long": "{max_length}개까지 고를 수 있습니다",
    "enum": "쓸 수 없는 값입니다",
    "literal_error": "쓸 수 없는 값입니다",
    "string_type": "글자로 적어 주세요",
    "int_type": "정수로 적어 주세요",
    "int_parsing": "정수로 적어 주세요",
    "int_from_float": "정수로 적어 주세요",
    "bool_parsing": "켜거나 끄는 값이어야 합니다",
    "bool_type": "켜거나 끄는 값이어야 합니다",
    "list_type": "목록이어야 합니다",
    "datetime_parsing": "날짜와 시각의 형식이 올바르지 않습니다",
    "datetime_from_date_parsing": "날짜와 시각의 형식이 올바르지 않습니다",
    "datetime_type": "날짜와 시각의 형식이 올바르지 않습니다",
    "json_invalid": "JSON 형식이 올바르지 않습니다",
    "value_error": "{error}",
}


def describe(errors: Sequence[Any]) -> str:
    return " · ".join(dict.fromkeys(_describe_one(error) for error in errors))


def _describe_one(error: dict[str, Any]) -> str:
    names = [part for part in error["loc"] if isinstance(part, str) and part not in _PLACES]
    label = next((_FIELD_LABELS[name] for name in reversed(names) if name in _FIELD_LABELS), None)
    template = _MESSAGES.get(error["type"], "올바르지 않은 값입니다")
    message = template.format(**error.get("ctx", {}))
    return f"{label or (names[-1] if names else '요청')}: {message}"
