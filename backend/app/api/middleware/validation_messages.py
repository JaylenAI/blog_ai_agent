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
}
_MESSAGES = {
    "missing": "값이 없습니다",
    "greater_than_equal": "{ge} 이상이어야 합니다",
    "less_than_equal": "{le} 이하여야 합니다",
    "string_too_short": "{min_length}자 이상이어야 합니다",
    "string_too_long": "{max_length}자까지 쓸 수 있습니다",
    "too_short": "{min_length}개 이상 골라야 합니다",
    "url_parsing": "형식이 올바르지 않습니다",
    "url_scheme": "http 나 https 주소만 쓸 수 있습니다",
    "too_long": "{max_length}개까지 고를 수 있습니다",
    "enum": "쓸 수 없는 값입니다",
    "literal_error": "쓸 수 없는 값입니다",
    "int_parsing": "정수로 적어 주세요",
    "int_from_float": "정수로 적어 주세요",
    "json_invalid": "JSON 형식이 올바르지 않습니다",
    "value_error": "{error}",
}


def describe(errors: Sequence[Any]) -> str:
    return " · ".join(dict.fromkeys(_describe_one(error) for error in errors))


def _describe_one(error: dict[str, Any]) -> str:
    names = [part for part in error["loc"] if isinstance(part, str)]
    label = next((_FIELD_LABELS[name] for name in reversed(names) if name in _FIELD_LABELS), None)
    template = _MESSAGES.get(error["type"])
    message = template.format(**error.get("ctx", {})) if template else error["msg"]
    return f"{label or names[-1] if names else '요청'}: {message}"
