import pytest

from app.claude.prompts.image_planner import ImagePlannerPrompt
from app.images.placement import place_images


def _image(heading: str, name: str = "a.svg", alt: str = "그림") -> dict:
    return {"filename": name, "alt": alt, "insert_after_heading": heading}


def test_an_image_never_splits_a_code_block() -> None:
    code = "```bash\nuv venv\n\n## 주석\nuv add x\n```"
    placed = place_images(f"## 1. 설치\n\n{code}\n\n설명", [_image("## 1. 설치")])
    assert placed == f"## 1. 설치\n\n{code}\n\n![그림](images/a.svg)\n\n설명"


def test_only_a_heading_line_counts_as_the_heading() -> None:
    content = "## 1. 개요\n\n뒤에서 캐시 전략을 다룬다.\n\n## 2. 캐시 전략\n\n본문.\n\n끝."
    placed = place_images(content, [_image("캐시 전략")])
    assert placed.endswith("## 2. 캐시 전략\n\n본문.\n\n![그림](images/a.svg)\n\n끝.")


@pytest.mark.parametrize(
    "introduced",
    [
        "```bash\nuv add x\n```",
        "<table>\n<tr><td>가</td></tr>\n</table>",
        "- 하나\n- 둘",
        "1. 하나\n\n2. 둘",
    ],
)
def test_an_image_goes_after_what_the_first_paragraph_introduces(introduced: str) -> None:
    content = f"## 1. 설치\n\n이렇게 합니다.\n\n{introduced}\n\n끝."
    placed = place_images(content, [_image("1. 설치")])
    assert placed.endswith(f"이렇게 합니다.\n\n{introduced}\n\n![그림](images/a.svg)\n\n끝.")


def test_images_keep_their_order_and_the_rest_of_the_text() -> None:
    content = "## 1. 가\n\n하나\n\n## 2. 나\n\n둘\n"
    images = [_image("1. 가", "a.svg"), _image("2. 나", "b.svg"), _image("1. 가", "c.svg")]
    placed = place_images(content, images)
    assert [line[-6:-1] for line in placed.splitlines() if line.startswith("!")] == [
        "a.svg",
        "c.svg",
        "b.svg",
    ]
    assert [line for line in placed.splitlines() if line and not line.startswith("!")] == [
        line for line in content.splitlines() if line
    ]


@pytest.mark.parametrize(
    ("content", "expected"),
    [
        ("## 1. 가\n\n하나\n\n## 2. 나\n\n둘", "둘\n\n![그림](images/a.svg)"),
        ("## 1. 가\n\n## 2. 나", "## 2. 나\n\n![그림](images/a.svg)"),
        ("제목 없는 글", "제목 없는 글\n\n![그림](images/a.svg)"),
        ("", "![그림](images/a.svg)"),
    ],
)
def test_without_a_matching_heading_the_last_section_gets_it(content: str, expected: str) -> None:
    assert place_images(content, [_image("없는 제목")]).endswith(expected)


def test_brackets_and_line_breaks_in_the_description_do_not_break_the_syntax() -> None:
    placed = place_images("## 1. 가\n\n나", [_image("1. 가", alt="표 [1] 구성\n둘째 줄")])
    assert placed.endswith("![표 (1) 구성 둘째 줄](images/a.svg)")


@pytest.mark.parametrize(("maximum", "expected"), [(1, "1장"), (3, "3장"), (6, "3~6장")])
def test_the_plan_asks_for_as_many_images_as_the_settings_allow(
    maximum: int, expected: str
) -> None:
    prompt = ImagePlannerPrompt().render(content="끝까지", topic="주제", max_images=maximum)
    assert f"이미지 {expected} 계획" in prompt
