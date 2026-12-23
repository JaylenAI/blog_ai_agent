import json
import shutil
import time
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.config import settings
from app.utils.logger import get_logger
from app.utils.text import count_characters, fingerprint

logger = get_logger(__name__)

# 지금 보이는 본문
CONTENT_FILE = "final.md"
# 앞 스테이지가 다음 스테이지에 남기는 것
META_FILE = "meta.json"
REFERENCES_FILE = "references.json"
OUTLINE_FILE = "outline.json"
CRITIQUE_FILE = "critique.json"
# 본문에 넣는 그림과 같은 폴더에 두는 대표 그림
THUMBNAIL_FILE = "thumbnail.png"


class FileManager:
    def __init__(self, base_dir: Path | None = None) -> None:
        self._base = base_dir or settings.sisyphus_path

    def article_dir(self, slug: str) -> Path:
        """글의 폴더. 읽기만 해도 빈 폴더가 생기지 않도록 여기서 만들지 않는다."""
        return self._base / slug

    def images_dir(self, slug: str) -> Path:
        return self.article_dir(slug) / "images"

    def make_images_dir(self, slug: str) -> Path:
        path = self.images_dir(slug)
        path.mkdir(parents=True, exist_ok=True)
        return path

    def write_text(self, slug: str, filename: str, content: str) -> Path:
        path = self.article_dir(slug) / filename
        path.parent.mkdir(parents=True, exist_ok=True)
        # 쓰다가 멈춰도 앞 내용이 반쯤 잘린 채 남지 않는다.
        partial = path.with_name(f"{path.name}.part")
        partial.write_text(content, encoding="utf-8")
        partial.replace(path)
        logger.info("Wrote %s (%d bytes)", path, len(content))
        return path

    def write_json(self, slug: str, filename: str, data: object) -> Path:
        content = json.dumps(data, ensure_ascii=False, indent=2)
        return self.write_text(slug, filename, content)

    def read_text(self, slug: str, filename: str) -> str | None:
        path = self.article_dir(slug) / filename
        if not path.exists():
            return None
        return path.read_text(encoding="utf-8")

    def read_object(self, slug: str, filename: str) -> dict[str, Any]:
        """JSON 객체. 파일이 없거나 객체가 아니면 비어 있다."""
        data = self._read_json(slug, filename)
        return data if isinstance(data, dict) else {}

    def read_rows(self, slug: str, filename: str) -> list[dict[str, Any]]:
        """JSON 객체의 목록. 파일이 없거나 목록이 아니면 비어 있다."""
        data = self._read_json(slug, filename)
        return [row for row in data if isinstance(row, dict)] if isinstance(data, list) else []

    def read_json(self, slug: str, filename: str) -> Any:
        return self._read_json(slug, filename)

    def _read_json(self, slug: str, filename: str) -> object:
        content = self.read_text(slug, filename)
        return None if content is None else json.loads(content)

    def exists(self, slug: str, filename: str) -> bool:
        return (self.article_dir(slug) / filename).exists()

    def stamp(self, slug: str, filename: str) -> str:
        """파일이 바뀌었는지 가리는 값. 파일이 없으면 빈 글자."""
        try:
            info = (self.article_dir(slug) / filename).stat()
        except FileNotFoundError:
            return ""
        return f"{info.st_mtime_ns}-{info.st_size}"

    def has_article(self, slug: str) -> bool:
        return self.article_dir(slug).exists()

    def list_files(self, slug: str) -> list[str]:
        path = self._base / slug
        if not path.exists():
            return []
        return sorted(f.name for f in path.iterdir() if f.is_file())

    def list_images(self, slug: str) -> list[str]:
        """본문에 넣는 그림. 대표 그림은 세지 않는다."""
        images = self.images_dir(slug)
        if not images.exists():
            return []
        suffixes = {".png", ".svg", ".jpg", ".jpeg"}
        return sorted(
            f.name for f in images.iterdir()
            if f.is_file() and f.suffix.lower() in suffixes and f.name != THUMBNAIL_FILE
        )

    def image_path(self, slug: str, name: str) -> Path | None:
        """글의 images 폴더 안에 있는 파일만 돌려준다."""
        path = self._base / slug / "images" / Path(name).name
        return path if Path(name).name == name and path.is_file() else None

    def drafts_dir(self, slug: str) -> Path:
        """글을 다 쓸 때까지만 두는 중간 답."""
        return self.article_dir(slug) / "drafts"

    def drawings_dir(self, slug: str) -> Path:
        """발행용으로 다시 그린 PNG 를 두는 자리. 아직 없을 수 있다."""
        return self._base / slug / "drawings"

    def drawing_path(self, slug: str, key: str) -> Path:
        return self.drawings_dir(slug) / f"{Path(key).name}.png"

    def delete_article_dir(self, slug: str) -> bool:
        path = self._base / slug
        if not path.exists():
            return False
        shutil.rmtree(path)
        logger.info("Deleted article directory: %s", path)
        return True

    def replace_content(self, slug: str, content: str, continues: str = "") -> None:
        """본문을 바꾼다. 있던 본문은 버전으로 남긴다.

        continues 는 이어서 고친 본문의 지문이다. 지금 본문이 그것이면 남기지 않는다.
        """
        current = self.read_text(slug, CONTENT_FILE)
        if current == content:
            return
        if current is None or fingerprint(current) != continues:
            self.backup_content(slug)
        self.write_text(slug, CONTENT_FILE, content)

    def backup_content(self, slug: str) -> str | None:
        content = self.read_text(slug, CONTENT_FILE)
        if not content:
            return None

        versions_dir = self.article_dir(slug) / "versions"
        versions_dir.mkdir(parents=True, exist_ok=True)
        ts = str(int(time.time() * 1_000_000))
        version_id = f"{ts}_{uuid.uuid4().hex[:8]}"
        version_file = versions_dir / f"{version_id}.md"
        version_file.write_text(content, encoding="utf-8")

        existing = sorted(versions_dir.glob("*.md"), key=lambda f: f.stem)
        for oldest in existing[: -settings.max_article_versions]:
            oldest.unlink()
            logger.info("Removed old version: %s", oldest)

        logger.info("Backed up content to version %s", version_id)
        return version_id

    def list_versions(self, slug: str) -> list[dict[str, Any]]:
        versions_dir = self._base / slug / "versions"
        if not versions_dir.exists():
            return []

        result = []
        for f in sorted(versions_dir.glob("*.md"), key=lambda f: f.stem, reverse=True):
            try:
                stem = f.stem
                ts_str = stem.split("_")[0] if "_" in stem else stem
                ts_val = int(ts_str)
                ts = ts_val / 1_000_000 if ts_val > 1e15 else ts_val / 1000
                content = f.read_text(encoding="utf-8")
                result.append({
                    "version_id": stem,
                    "timestamp": datetime.fromtimestamp(ts, UTC).isoformat(),
                    "size": len(content),
                    "word_count": count_characters(content),
                })
            except (ValueError, OSError):
                continue
        return result

    def get_version_content(self, slug: str, version_id: str) -> str | None:
        version_file = self._base / slug / "versions" / f"{version_id}.md"
        if version_file.name != f"{version_id}.md" or not version_file.is_file():
            return None
        return version_file.read_text(encoding="utf-8")

    def restore_version(self, slug: str, version_id: str) -> bool:
        content = self.get_version_content(slug, version_id)
        if content is None:
            return False
        self.replace_content(slug, content)
        logger.info("Restored version %s for %s", version_id, slug)
        return True
