def count_characters(text: str) -> int:
    """공백과 줄바꿈을 뺀 글자 수. 화면과 DB 가 말하는 「글자 수」는 모두 이 값이다."""
    return len(text.replace(" ", "").replace("\n", ""))


def cut_bytes(text: str, limit: int) -> str:
    """UTF-8 바이트 수로 자른다. 글자 중간에서 잘린 바이트는 버린다."""
    return text.encode()[:limit].decode(errors="ignore")
