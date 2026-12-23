from app.utils.markdown import (
    code_blocks,
    image_paths,
    reading_length,
    replace_code_blocks,
    section_heading,
    split_lead,
    split_sections,
    strip_wrapping_code_fence,
    without_number,
    written_text,
)


def test_strips_markdown_wrapping_fence() -> None:
    text = "```markdown\n## 제목\n\n본문입니다.\n```"
    assert strip_wrapping_code_fence(text) == "## 제목\n\n본문입니다."


def test_strips_bare_wrapping_fence() -> None:
    text = "```\n## 제목\n본문\n```"
    assert strip_wrapping_code_fence(text) == "## 제목\n본문"


def test_keeps_inner_code_blocks() -> None:
    """바깥 펜스를 벗기되 본문 안의 정상 코드블록은 유지한다."""
    text = "```markdown\n## 제목\n\n```bash\nls -l\n```\n\n끝.\n```"
    result = strip_wrapping_code_fence(text)
    assert result.startswith("## 제목")
    assert "```bash\nls -l\n```" in result
    assert not result.startswith("```markdown")


def test_does_not_touch_real_code_block() -> None:
    """언어가 bash 등이면 진짜 코드블록이므로 벗기지 않는다."""
    text = "```bash\nls -l\n```"
    assert strip_wrapping_code_fence(text) == text


def test_no_fence_returns_unchanged() -> None:
    text = "## 제목\n\n그냥 본문입니다."
    assert strip_wrapping_code_fence(text) == text


def test_double_wrapping_is_unwrapped() -> None:
    text = "```markdown\n```markdown\n## 제목\n```\n```"
    result = strip_wrapping_code_fence(text)
    assert result == "## 제목"


def test_partial_fence_not_wrapping_is_kept() -> None:
    """본문 일부만 펜스인 경우(전체를 감싸지 않음)는 그대로 둔다."""
    text = "앞 문단\n\n```bash\nls\n```\n\n뒤 문단"
    assert strip_wrapping_code_fence(text) == text


def test_notes_left_by_the_model_are_not_part_of_the_article() -> None:
    code = "```html\n<!-- 독자가 볼 주석 -->\n<p>본문</p>\n```"
    answer = (
        "```markdown\n## 1. 하나\n\n앞 문단\n<!-- TODO: 측정한\n시간 기재 -->\n\n"
        f"{code}\n\n`<!-- 주석 -->` 은 이렇게 씁니다.\n<!-- 끝 -->\n```"
    )
    assert written_text(answer) == (
        f"## 1. 하나\n\n앞 문단\n\n{code}\n\n`<!-- 주석 -->` 은 이렇게 씁니다."
    )


SHELL = "```bash\n## 제목처럼 보이는 주석\nls\n```"


def test_sections_start_at_h2_outside_code() -> None:
    content = f"# 글 제목\n\n## 1. 하나\n\n{SHELL}\n\n## 2. 둘\n\n### 작은 제목\n\n끝"
    first, second = split_sections(content)
    assert first.startswith("# 글 제목")
    assert SHELL in first
    assert [section_heading(first), section_heading(second)] == ["## 1. 하나", "## 2. 둘"]
    assert "### 작은 제목" in second
    assert split_sections("제목 없는 글") == []


def test_split_lead_separates_the_title() -> None:
    lead, section = split_lead("# 글 제목\n\n## 1. 하나\n\n본문")
    assert (lead, section) == ("# 글 제목\n\n", "## 1. 하나\n\n본문")
    assert split_lead(section) == ("", section)


def test_code_blocks_are_swapped_in_order() -> None:
    text = "```\na\n```\n사이\n```\nb\n```"
    assert code_blocks(text) == ["```\na\n```", "```\nb\n```"]
    swapped = replace_code_blocks(text, ["```\n1\\n\n```", "```\n2\n```"])
    assert swapped == "```\n1\\n\n```\n사이\n```\n2\n```"


def test_image_paths_ignore_code() -> None:
    text = '![가](images/a.png "설명")\n\n```\n![나](images/b.png)\n```'
    assert image_paths(text) == ["images/a.png"]


def test_reading_length_counts_only_what_people_read() -> None:
    assert reading_length("## 제목\n\n본문 [문서](https://example.com/very/long) 끝") == 13
    assert reading_length("앞\n\n![그림](images/a.svg)\n\n```python\nx = 1\n```\n\n뒤") == 3
    assert reading_length("<table>\n  <tr><td>값</td><td>a < b</td></tr>\n</table>") == 6


def test_number_in_front_of_a_heading_is_removed() -> None:
    headings = ["2. 구조", "2-1. 구조", "2.1 구조", "구조"]
    assert {without_number(heading) for heading in headings} == {"구조"}
