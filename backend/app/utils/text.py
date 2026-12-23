import hashlib


def cut_bytes(text: str, limit: int) -> str:
    """UTF-8 바이트 수로 자른다. 글자 중간에서 잘린 바이트는 버린다."""
    return text.encode()[:limit].decode(errors="ignore")


def fingerprint(text: str) -> str:
    """같은 글인지 가리는 값. 줄바꿈 방식과 앞뒤 공백은 보지 않는다."""
    return hashlib.sha256("\n".join(text.strip().splitlines()).encode()).hexdigest()
