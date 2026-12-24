from collections.abc import Iterable
from typing import Annotated

from pydantic import AfterValidator


def clean_tags(tags: Iterable[object]) -> list[str]:
    """앞뒤 공백과 빈 태그, 겹치는 태그를 걷어 낸다. 차례는 지킨다."""
    return list(dict.fromkeys(name for tag in tags if (name := str(tag).strip())))


Tags = Annotated[list[str], AfterValidator(clean_tags)]
