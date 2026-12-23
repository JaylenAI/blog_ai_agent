"""서버가 대신 부르는 주소가 내부망을 가리키지 않는지 확인한다."""

import asyncio
import ipaddress
import socket
from urllib.parse import urlsplit

from app.exceptions import InvalidInputError


async def ensure_public_address(url: str) -> None:
    """이름이 가리키는 주소가 하나라도 내부망이면 거절한다."""
    parts = urlsplit(url)
    host = parts.hostname or ""
    try:
        found = await asyncio.get_running_loop().getaddrinfo(
            host, parts.port or parts.scheme, type=socket.SOCK_STREAM
        )
    except OSError as e:
        raise InvalidInputError(f"주소를 찾을 수 없습니다: {host}") from e
    for *_, address in found:
        if not ipaddress.ip_address(address[0].split("%")[0]).is_global:
            raise InvalidInputError(f"내부망 주소로는 보낼 수 없습니다: {host}")
