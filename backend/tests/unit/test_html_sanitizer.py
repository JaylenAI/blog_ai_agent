import pytest

from app.publishers.html_sanitizer import sanitize_html


@pytest.mark.parametrize(
    "attack",
    [
        "<script>alert(1)</script>",
        "<img src=x onerror=alert(1)>",
        '<a href="javascript:alert(1)">x</a>',
        '<a href="java&#10;script:alert(1)">x</a>',
        '<iframe src="https://evil.example"></iframe>',
        '<svg onload="alert(1)"><script>alert(1)</script></svg>',
        '<div style="background:url(javascript:alert(1))">x</div>',
        '<img src="data:text/html;base64,PHNjcmlwdD4=">',
        '<form action="https://evil.example"><button>x</button></form>',
    ],
)
def test_attacks_leave_nothing_that_runs(attack: str) -> None:
    html = sanitize_html(attack).lower()

    for danger in ("<script", "onerror", "onload", "javascript:", "script:", "<iframe", "<form"):
        assert danger not in html
    assert "text/html" not in html


def test_unknown_tags_are_shown_as_text() -> None:
    assert sanitize_html("<p>Map<Key> 를 쓴다</p>") == "<p>Map&lt;Key&gt; 를 쓴다</p>"


def test_unbalanced_tags_are_closed() -> None:
    assert sanitize_html("<ul><li>가") == "<ul><li>가</li></ul>"
    assert sanitize_html("가</div></p>") == "가"


def test_written_style_wins_over_the_default() -> None:
    html = sanitize_html('<table><tr><td style="padding: 4px; color: red">가</td></tr></table>')

    assert "padding: 4px;" in html
    assert "color: red;" in html
    assert "border: 1px solid #ddd;" in html


def test_row_background_is_not_covered_by_header_cells() -> None:
    html = sanitize_html('<table><tr style="background: #eee"><th>가</th></tr></table>')

    assert "#f5f5f5" not in html


def test_missing_image_becomes_a_visible_slot() -> None:
    html = sanitize_html('<img src="images/a.png" alt="구조도">', image_source=lambda _: None)

    assert "<img" not in html
    assert "[그림 자리] a.png — 구조도" in html
