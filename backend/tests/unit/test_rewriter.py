import pytest

from app.pipeline.rewriter import accept_revision, keep_structure

BEFORE = """## 2. 구조

첫 문단입니다.

![구조도](images/arch.svg)

```python
print("원문")
```

<table><tr><td>1</td></tr></table>"""


def test_code_is_put_back_exactly() -> None:
    after = BEFORE.replace("첫 문단", "고친 문단").replace('print("원문")', 'print( "바뀜" )')
    kept = keep_structure(BEFORE, after, min_chars=10)
    assert "고친 문단" in kept
    assert 'print("원문")' in kept
    assert "바뀜" not in kept


@pytest.mark.parametrize(
    ("old", "new", "reason"),
    [
        ("## 2. 구조", "## 2. 새 구조", "소제목"),
        ("첫 문단입니다.", "첫 문단입니다.\n\n## 3. 끼어든 제목", "소제목"),
        ("```python\nprint(\"원문\")\n```", "", "코드 블록"),
        ("images/arch.svg", "images/other.svg", "이미지"),
        ("<table><tr><td>1</td></tr></table>", "", "표"),
    ],
)
def test_answer_that_lost_something_is_refused(old: str, new: str, reason: str) -> None:
    with pytest.raises(ValueError, match=reason):
        keep_structure(BEFORE, BEFORE.replace(old, new), min_chars=10)


def test_answer_that_shrank_too_much_is_refused() -> None:
    with pytest.raises(ValueError, match="너무 줄었습니다"):
        keep_structure(BEFORE, BEFORE, min_chars=len(BEFORE) + 1)


def test_requested_change_may_touch_heading_and_code() -> None:
    after = BEFORE.replace("구조", "새 구조", 1).replace('print("원문")', 'print("새 예제")')
    assert accept_revision(BEFORE, after) == after


@pytest.mark.parametrize(
    ("after", "reason"),
    [
        ("바꿀 곳이 없습니다", "섹션 하나"),
        (f"{BEFORE}\n\n## 3. 나눈 섹션\n\n내용", "섹션 하나"),
        ("## 2. 구조\n", "소제목만"),
        ("## 2. 구조\n\n```python\nprint(", "코드 블록"),
        ("## 2. 구조\n\n![새 그림](images/none.svg)", "없는 이미지"),
    ],
)
def test_requested_change_that_breaks_the_article_is_refused(after: str, reason: str) -> None:
    with pytest.raises(ValueError, match=reason):
        accept_revision(BEFORE, after)
