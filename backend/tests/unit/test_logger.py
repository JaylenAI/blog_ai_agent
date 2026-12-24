import logging

from app.utils.logger import get_logger, setup_logging


def test_get_logger_returns_named_logger() -> None:
    logger = get_logger("test.module")
    assert logger.name == "test.module"
    assert isinstance(logger, logging.Logger)


def test_setup_logging_configures_root() -> None:
    setup_logging("INFO")
    root = logging.getLogger()
    assert root.level in (logging.DEBUG, logging.INFO, logging.WARNING)
    assert len(root.handlers) == 1


def test_setup_logging_suppresses_uvicorn_access() -> None:
    setup_logging("INFO")
    uvicorn_logger = logging.getLogger("uvicorn.access")
    assert uvicorn_logger.level == logging.WARNING
