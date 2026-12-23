import hashlib
import json
import re
import shutil
from datetime import UTC, datetime
from pathlib import Path

from app.exceptions import InvalidStateError
from app.publishers.html_converter import blog_time
from app.schemas.settings import ObsidianSettings
from app.services.publish_service import CONTENT_FILE
from app.utils.file_manager import FileManager
from app.utils.logger import get_logger
from app.utils.markdown import strip_wrapping_code_fence
from app.utils.text import cut_bytes

logger = get_logger(__name__)

ATTACHMENTS_DIR = "attachments"
RECORD_FILE = "obsidian.json"
MAX_KEYWORD_TAGS = 5
MAX_NAME_BYTES = 200
MAX_SAME_TITLE = 1000

# 파일 이름에 쓸 수 없거나 옵시디언 링크를 깨뜨리는 글자.
_UNSAFE_IN_NAME = re.compile(r'[\\/:*?"<>|#^\[\]\x00-\x1f]+')
_UNSAFE_IN_TAG = re.compile(r"[^\w/-]+")
_IMAGE_LINK = re.compile(r"(!\[[^\]]*\]\()(?:\./)?images/([^)\s]+)")
_LINK_ESCAPES = str.maketrans({"%": "%25", " ": "%20", "(": "%28", ")": "%29"})


class ObsidianService:
    """글을 볼트의 노트로 저장한다. 내가 쓰고 그 뒤로 손대지 않은 노트만 덮어쓴다."""

    def __init__(self, file_manager: FileManager, options: ObsidianSettings) -> None:
        self._fm = file_manager
        self._vault_path = options.vault_path
        self._tags = options.frontmatter_tags

    @property
    def vault_configured(self) -> bool:
        return bool(self._vault_path)

    def save_article(self, slug: str, *, title: str = "", published_url: str = "") -> Path:
        vault = self._vault()
        content = self._fm.read_text(slug, CONTENT_FILE)
        if not content:
            raise InvalidStateError("아직 만들어진 본문이 없습니다")

        meta = self._fm.read_json(slug, "meta.json")
        meta = meta if isinstance(meta, dict) else {}
        title = title or meta.get("title", slug)
        target = self._own_note(slug) or _free_note(vault, _note_name(title))

        body = self._attach_images(slug, strip_wrapping_code_fence(content), target)
        note = format_obsidian_note(
            body, {**meta, "title": title}, self._tags, published_url=published_url
        )
        target.write_text(note, encoding="utf-8")
        self._fm.write_json(slug, RECORD_FILE, {"path": str(target), "sha256": _digest(note)})
        logger.info("Obsidian 저장 완료: %s", target)
        return target

    def refresh_note(self, slug: str, *, title: str, published_url: str) -> None:
        """저장해 둔 노트가 있으면 지금 상태로 다시 쓴다. 없거나 사용자가 고쳤으면 두고 간다."""
        if self.vault_configured and self._own_note(slug):
            self.save_article(slug, title=title, published_url=published_url)

    def _vault(self) -> Path:
        if not self._vault_path:
            raise InvalidStateError("Obsidian 폴더를 설정에서 먼저 정해 주세요")
        vault = Path(self._vault_path).expanduser()
        if not vault.is_dir():
            raise InvalidStateError(f"Obsidian 폴더가 없습니다: {vault}")
        return vault

    def _own_note(self, slug: str) -> Path | None:
        """지난번에 저장한 노트. 사용자가 고쳤거나 볼트가 바뀌었으면 새 노트로 저장한다."""
        record = self._fm.read_json(slug, RECORD_FILE)
        if not isinstance(record, dict):
            return None
        path = Path(record["path"])
        if not path.is_file() or path.parent != self._vault():
            return None
        return path if _digest(path.read_text(encoding="utf-8")) == record["sha256"] else None

    def _attach_images(self, slug: str, content: str, note: Path) -> str:
        """그림을 노트 이름의 첨부 폴더로 복사하고 본문의 주소를 그리로 돌린다."""
        copied: set[str] = set()
        for name in self._fm.list_images(slug):
            folder = note.parent / ATTACHMENTS_DIR / note.stem
            folder.mkdir(parents=True, exist_ok=True)
            shutil.copy2(self._fm.images_dir(slug) / name, folder / name)
            copied.add(name)

        def relink(match: re.Match[str]) -> str:
            head, name = match.groups()
            if name not in copied:
                return match.group(0)
            return head + f"{ATTACHMENTS_DIR}/{note.stem}/{name}".translate(_LINK_ESCAPES)

        return _IMAGE_LINK.sub(relink, content)


def format_obsidian_note(
    content: str, meta: dict, tags: list[str], *, published_url: str = ""
) -> str:
    keywords = [str(word) for word in meta.get("seo_keywords") or []][:MAX_KEYWORD_TAGS]
    all_tags = [
        *tags,
        f"category/{_tag(str(meta.get('category') or 'uncategorized').lower())}",
        *(f"keyword/{_tag(word)}" for word in keywords),
    ]
    lines = [
        "---",
        "tags:",
        *(f"  - {tag}" for tag in dict.fromkeys(all_tags)),
        f"date: {blog_time(datetime.now(UTC))[:10]}",
        # JSON 문자열은 YAML 에서도 그대로 유효해서 제목의 따옴표가 깨지지 않는다.
        f"title: {json.dumps(meta.get('title', ''), ensure_ascii=False)}",
        f"status: {'published' if published_url else 'draft'}",
    ]
    if published_url:
        lines.append(f"url: {json.dumps(published_url, ensure_ascii=False)}")
    return "\n".join([*lines, "---", "", content])


def _tag(text: str) -> str:
    """옵시디언 태그에는 띄어쓰기와 문장 부호를 쓸 수 없다."""
    return _UNSAFE_IN_TAG.sub("-", text.replace("/", "-")).strip("-")


def _note_name(title: str) -> str:
    name = " ".join(_UNSAFE_IN_NAME.sub(" ", title).split())
    return cut_bytes(name, MAX_NAME_BYTES).strip(". ") or "제목 없음"


def _free_note(vault: Path, name: str) -> Path:
    for number in range(1, MAX_SAME_TITLE + 1):
        path = vault / (f"{name}.md" if number == 1 else f"{name} ({number}).md")
        if not path.exists():
            return path
    raise InvalidStateError(f"같은 제목의 노트가 너무 많습니다: {name}")


def _digest(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()
