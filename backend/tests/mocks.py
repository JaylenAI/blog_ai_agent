from unittest.mock import MagicMock

from app.utils.file_manager import FileManager


def mock_file_manager() -> MagicMock:
    """아직 글 폴더가 하나도 없는 파일 관리자. 필요한 값은 시험마다 채운다."""
    mock = MagicMock(spec=FileManager)
    mock.has_article.return_value = False
    mock.read_text.return_value = None
    mock.read_object.return_value = {}
    mock.read_rows.return_value = []
    mock.stamp.return_value = ""
    return mock


def serve_json(mock: MagicMock, files: dict[str, dict | list]) -> None:
    """이름이 같은 파일의 내용을 돌려준다. 없는 파일은 진짜처럼 비어 있다."""
    mock.read_object.side_effect = lambda slug, filename: files.get(filename, {})
    mock.read_rows.side_effect = lambda slug, filename: files.get(filename, [])
