import pytest

from app.claude.parser import ResultCollector, extract_json


def _collect(*lines: str) -> ResultCollector:
    collector = ResultCollector()
    for line in lines:
        collector.feed(line)
    return collector


def test_only_the_final_answer_is_kept() -> None:
    result = _collect(
        '{"type":"system","subtype":"init","session_id":"abc"}',
        '{"type":"assistant","message":{"content":[{"type":"text","text":"중간"}]}}',
        '{"type":"result","result":"끝","session_id":"abc","total_cost_usd":0.01}',
    )
    assert (result.text, result.session_id, result.cost_usd) == ("끝", "abc", 0.01)
    assert result.finished and not result.is_error


def test_error_code_is_remembered() -> None:
    result = _collect(
        '{"type":"assistant","error":"rate_limit","message":{"content":[]}}',
        '{"type":"result","is_error":true,"result":"limit"}',
    )
    assert result.is_error
    assert result.error_code == "rate_limit"


@pytest.mark.parametrize("line", ["", "  ", "not json", '{"type":"assis', "[1]"])
def test_broken_lines_are_ignored(line: str) -> None:
    assert not _collect(line).finished


def test_extract_json_direct() -> None:
    result = extract_json('{"slug": "what-is-ai", "title": "테스트"}')
    assert result["slug"] == "what-is-ai"


def test_extract_json_from_code_block() -> None:
    text = 'Here is the analysis:\n```json\n{"slug": "test"}\n```\nDone.'
    result = extract_json(text)
    assert result["slug"] == "test"


def test_extract_json_from_code_block_no_lang() -> None:
    text = '```\n{"key": "value"}\n```'
    result = extract_json(text)
    assert result["key"] == "value"


def test_extract_json_embedded_in_text() -> None:
    text = 'Some preamble text {"slug": "embedded"} and more text'
    result = extract_json(text)
    assert result["slug"] == "embedded"


def test_extract_json_array() -> None:
    text = 'Results: [1, 2, 3]'
    result = extract_json(text)
    assert result == [1, 2, 3]


def test_extract_json_raises_on_no_json() -> None:
    with pytest.raises(ValueError, match="JSON 을 찾지 못했습니다"):
        extract_json("absolutely no json here")


def test_extract_json_whitespace() -> None:
    result = extract_json('  \n  {"key": "val"}  \n  ')
    assert result["key"] == "val"
