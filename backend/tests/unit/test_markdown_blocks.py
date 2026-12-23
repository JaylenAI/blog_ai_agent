import time

import pytest

from app.publishers.html_converter import markdown_to_html


def test_tables_keep_every_row_and_carry_their_own_style() -> None:
    html = markdown_to_html("| 이름 | 값 |\n|:--|--:|\n| 가 | 1 |\n| `x|y` | **2** |")

    assert html.count("<tr>") == 3
    assert "<code>x|y</code>" in html
    assert "<strong>2</strong>" in html
    assert "border: 1px solid #ddd" in html
    assert "text-align: right" in html


def test_several_tables_in_one_article_stay_separate() -> None:
    table = "| 가 | 나 |\n|---|---|\n| 1 | 2 |"
    html = markdown_to_html(f"{table}\n\n중간 문단\n\n{table}")

    assert html.count("<table") == 2
    assert "<p>중간 문단</p>" in html


def test_short_rows_are_filled_and_pipes_in_text_are_not_tables() -> None:
    html = markdown_to_html("| 가 | 나 |\n|---|---|\n| 1 |\n\nA | B 는 표가 아니다")

    assert html.count("<td") == 2
    assert "<p>A | B 는 표가 아니다</p>" in html


def test_ordered_list_keeps_numbers_around_a_code_block() -> None:
    html = markdown_to_html("1. 하나\n2. 둘\n```bash\nls\n```\n3. 셋")

    assert html.startswith("<ol>")
    assert '<ol start="3">' in html


def test_nested_list_and_code_inside_an_item() -> None:
    html = markdown_to_html("- 바깥\n  - 안쪽\n\n  ```bash\n  ls -la\n  ```\n- 다음")

    assert "<ul>\n<li>안쪽</li>\n</ul>" in html
    assert '<pre><code class="language-bash">ls -la</code></pre>' in html
    assert html.count("<ul>") == 2


def test_callout_with_a_list_is_one_quote() -> None:
    html = markdown_to_html("> 💡 **핵심**\n>\n> - 하나\n> - 둘")

    assert html.count("<blockquote>") == 1
    assert "<strong>핵심</strong>" in html
    assert "<li>둘</li>" in html


def test_code_is_never_formatted() -> None:
    html = markdown_to_html("`**그대로**` 와\n\n```\n# 주석\n- 목록 아님\n```")

    assert "<code>**그대로**</code>" in html
    assert "# 주석\n- 목록 아님" in html


@pytest.mark.parametrize(
    ("markdown", "expected"),
    [
        ("**검색기(Retriever)**는", "<strong>검색기(Retriever)</strong>는"),
        ("snake_case_name", "snake_case_name"),
        ("A&B 와 a < b", "A&amp;B 와 a &lt; b"),
        ("List<String> 타입", "List&lt;String&gt; 타입"),
        ("[위키](https://e.org/A_(b))", '<a href="https://e.org/A_(b)">위키</a>'),
        ("- [x] 끝냄", "<li>☑ 끝냄</li>"),
        ("한 줄  \n다음 줄", "한 줄<br>\n다음 줄"),
    ],
)
def test_inline_details(markdown: str, expected: str) -> None:
    assert expected in markdown_to_html(markdown)


def test_html_table_with_blank_lines_is_one_block() -> None:
    html = markdown_to_html(
        "<table>\n<tr><th>항목</th></tr>\n\n<tr><td>**값**</td></tr>\n</table>\n\n뒤 문단"
    )

    assert html.count("<table") == 1
    assert html.count("</table>") == 1
    assert "<p>뒤 문단</p>" in html


def test_markdown_inside_a_cell_is_read_after_a_blank_line() -> None:
    html = markdown_to_html("<table>\n<tr>\n<td>\n\n**굵게**\n\n- 하나\n\n</td>\n</tr>\n</table>")

    assert "<strong>굵게</strong>" in html
    assert "<li>하나</li>" in html
    assert html.index("<li>") < html.index("</td>")


def test_long_runs_of_unmatched_marks_are_fast() -> None:
    started = time.perf_counter()
    markdown_to_html("*a " * 20_000)

    assert time.perf_counter() - started < 3


def test_unclosed_fence_keeps_the_rest_as_code() -> None:
    assert "<pre><code>끝이 없는 코드</code></pre>" in markdown_to_html("```\n끝이 없는 코드")


def test_image_and_caption_become_one_figure() -> None:
    html = markdown_to_html("![구조](a.png)\n\n*그림 1. 구조*")

    assert html.count("<figure") == 1
    assert "<figcaption" in html
    assert "그림 1. 구조" in html
