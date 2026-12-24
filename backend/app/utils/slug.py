import re

from app.utils.text import cut_bytes

# 폴더 이름은 글자 수가 아니라 바이트로 255 까지다. 한글은 한 글자가 3바이트이고,
# 뒤에 붙는 번호와 파일 이름의 자리를 남긴다.
MAX_SLUG_BYTES = 180
FALLBACK_SLUG = "untitled"


def generate_slug(text: str) -> str:
    slug = text.lower().strip()
    slug = re.sub(r"[^\w\s가-힣-]", "", slug)
    slug = re.sub(r"[\s_]+", "-", slug)
    slug = re.sub(r"-+", "-", slug)
    return cut_bytes(slug, MAX_SLUG_BYTES).strip("-") or FALLBACK_SLUG
