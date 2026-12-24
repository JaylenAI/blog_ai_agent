"""글을 쓰는 동안 모델이 돌려준 답을 남겨 둔다. 멈췄다 이어 갈 때 같은 요청을 다시 보내지 않는다."""

import hashlib
import shutil
from pathlib import Path

from app.utils.file_manager import FileManager


class Drafts:
    """요청문이 같으면 같은 답이다. 아웃라인이나 말투가 바뀌면 요청문이 달라져 새로 쓴다."""

    def __init__(self, files: FileManager, slug: str) -> None:
        self._dir = files.drafts_dir(slug)

    def find(self, prompt: str) -> str | None:
        path = self._path(prompt)
        return path.read_text(encoding="utf-8") if path.exists() else None

    def keep(self, prompt: str, answer: str) -> None:
        self._dir.mkdir(parents=True, exist_ok=True)
        path = self._path(prompt)
        # 쓰는 도중에 꺼져도 반만 적힌 답이 남지 않는다.
        partial = path.with_suffix(".partial")
        partial.write_text(answer, encoding="utf-8")
        partial.replace(path)

    def clear(self) -> None:
        shutil.rmtree(self._dir, ignore_errors=True)

    def _path(self, prompt: str) -> Path:
        return self._dir / f"{hashlib.sha256(prompt.encode()).hexdigest()}.txt"
