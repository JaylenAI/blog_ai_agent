from unittest.mock import MagicMock

from app.utils.file_manager import FileManager


def mock_file_manager() -> MagicMock:
    """아직 글 폴더가 하나도 없는 파일 관리자. 필요한 값은 시험마다 채운다."""
    mock = MagicMock(spec=FileManager)
    mock.has_article.return_value = False
    mock.read_text.return_value = None
    mock.stamp.return_value = ""
    return mock
