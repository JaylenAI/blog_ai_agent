"""규칙 검사 하나하나와, 걸렸을 때 어느 섹션을 고치라고 하는지."""

import pytest

from app.formats.schema import (
    CharCountSpec,
    ElementSpec,
    FormatSpec,
    RangeSpec,
    SeoSpec,
    StructureSpec,
    ValidationSpec,
)
from app.pipeline.rules import RULES, CheckTarget, run_rule_checks
from app.pipeline.rules.phrases import (
    check_ai_tell_words,
    check_slop_can_do,
    check_slop_empty_emphasis,
    check_slop_superlatives,
)
from app.pipeline.rules.search import (
    check_comparison_tables,
    check_definition_patterns,
    check_heading_keyword,
    check_image_alt,
    check_keyword_density,
    check_keyword_presence,
    check_quantitative_data,
    check_title_length,
)
from app.pipeline.rules.sentences import check_burstiness, check_readability, check_slop_monotony
from app.pipeline.rules.structure import (
    check_char_count,
    check_conclusion_section,
    check_html_tables,
    check_intro_section,
    check_no_faq,
    check_no_references_section,
    check_section_count,
)
from app.utils.markdown import split_sections

GOOD_CONTENT = (
    "# AI란 무엇인가?\n\n"
    + "## 1. 들어가며\n\n" + "가" * 500 + "\n\n"
    + "## 2. 기본 개념\n\n" + "나" * 800 + "\n\n"
    + "## 3. 활용 사례\n\n" + "다" * 800 + "\n\n"
    + "## 4. 핵심 기술\n\n" + "라" * 800 + "\n\n"
    + "## 5. 도입 방법\n\n" + "마" * 800 + "\n\n"
    + "## 6. 주의사항\n\n" + "바" * 800 + "\n\n"
    + "## 7. 미래 전망\n\n" + "사" * 800 + "\n\n"
    + "## 8. 마치며\n\n" + "아" * 500 + "\n"
)

DEFAULT_SPEC = FormatSpec(
    id="concept",
    name="개념 해설형",
    structure=StructureSpec(
        section_count=RangeSpec(min=7, max=9),
        char_count=CharCountSpec(standard=(6000, 8000), long=(10000, 13000)),
    ),
    elements=ElementSpec(),
    validation=ValidationSpec(
        intro_keywords=["들어가며"],
        closing_keywords=["마치며"],
    ),
    seo=SeoSpec(),
)


def test_check_char_count_pass() -> None:
    result = check_char_count("가" * 7000, DEFAULT_SPEC.plan())
    assert result["passed"] is True


def test_check_char_count_too_short() -> None:
    result = check_char_count("가" * 100, DEFAULT_SPEC.plan())
    assert result["passed"] is False


def test_check_char_count_too_long() -> None:
    result = check_char_count("가" * 20000, DEFAULT_SPEC.plan())
    assert result["passed"] is False


def test_check_section_count_pass() -> None:
    content = "\n".join(f"## Section {i}" for i in range(8))
    result = check_section_count(content, DEFAULT_SPEC.plan())
    assert result["passed"] is True


def test_check_section_count_too_few() -> None:
    content = "## Section 1\n## Section 2"
    result = check_section_count(content, DEFAULT_SPEC.plan())
    assert result["passed"] is False


def test_long_articles_are_checked_against_the_long_plan() -> None:
    standard, long = DEFAULT_SPEC.plan(), DEFAULT_SPEC.plan("long")
    assert check_char_count("가" * 7000, long)["passed"] is False
    assert check_char_count("가" * 12000, long)["passed"] is True
    assert check_char_count("가" * 12000, standard)["passed"] is False
    ten = "\n".join(f"## {i}. 제목\n### {i}-1. 소제목" for i in range(1, 11))
    assert check_section_count(ten, long)["message"] == "10개 섹션"


def test_out_of_range_message_says_which_way() -> None:
    plan = DEFAULT_SPEC.plan()
    short = check_char_count("가" * 100, plan)["message"]
    assert short == "공백 포함 100자(코드와 태그 제외) — 모자랍니다"
    assert check_char_count("가" * 20000, plan)["message"].endswith("— 넘었습니다")


def test_code_and_markup_do_not_make_an_article_too_long() -> None:
    code = "```python\n" + "x = 1\n" * 2000 + "```"
    table = "<table>\n" + "  <tr><td>값</td></tr>\n" * 200 + "</table>"
    image = "![설명](images/a.svg)"
    text = "\n\n".join(["가" * 7000, code, table, image, "[문서](https://example.com/a)"])
    assert check_char_count(text, DEFAULT_SPEC.plan())["passed"] is True
    assert check_char_count(text.replace("가", ""), DEFAULT_SPEC.plan())["passed"] is False


def test_check_intro_section() -> None:
    assert check_intro_section("## 1. 들어가며\n본문", DEFAULT_SPEC)["passed"] is True
    assert check_intro_section("## 1. 소개\n본문", DEFAULT_SPEC)["passed"] is False


def test_check_conclusion_section() -> None:
    assert check_conclusion_section("## 마치며\n결론", DEFAULT_SPEC)["passed"] is True
    assert check_conclusion_section("## 결론\n끝", DEFAULT_SPEC)["passed"] is False


def test_check_no_faq_pass() -> None:
    assert check_no_faq("일반 본문입니다.")["passed"] is True


def test_check_no_faq_fail() -> None:
    assert check_no_faq("## FAQ\n질문1")["passed"] is False
    assert check_no_faq("자주 묻는 질문")["passed"] is False


def test_check_no_references_section() -> None:
    assert check_no_references_section("일반 본문")["passed"] is True
    assert check_no_references_section("## 참고 자료\n링크")["passed"] is False
    assert check_no_references_section("## References\nlinks")["passed"] is False


def test_check_html_tables_pass() -> None:
    assert check_html_tables("본문 <table><tr><td>값</td></tr></table>")["passed"] is True


def test_check_html_tables_fail() -> None:
    content = "| 항목 | 값 |\n|---|---|\n| A | 1 |"
    assert check_html_tables(content)["passed"] is False


def test_check_html_tables_in_code_block_pass() -> None:
    content = "```\n| 항목 | 값 |\n|---|---|\n```"
    assert check_html_tables(content)["passed"] is True


def test_check_title_length_pass() -> None:
    assert check_title_length("짧은 제목")["passed"] is True


def test_check_title_length_fail() -> None:
    assert check_title_length("가" * 70)["passed"] is False


def test_check_title_length_empty() -> None:
    assert check_title_length("")["passed"] is False


def test_check_keyword_presence() -> None:
    content = "AI와 인공지능에 대해 알아봅니다."
    keywords = ["AI", "인공지능", "딥러닝"]
    result = check_keyword_presence(content, keywords)
    assert result["passed"] is True
    assert result["score"] > 0.5


def test_check_keyword_no_keywords() -> None:
    result = check_keyword_presence("본문", [])
    assert result["passed"] is False


def test_slop_can_do_pass() -> None:
    assert check_slop_can_do("일반 문장입니다.")["passed"] is True


def test_slop_can_do_fail() -> None:
    text = "할 수 있습니다. " * 8
    result = check_slop_can_do(text)
    assert result["passed"] is False
    assert result["score"] < 1.0


def test_slop_empty_emphasis_pass() -> None:
    assert check_slop_empty_emphasis("이것은 중요한 개념입니다.")["passed"] is True


def test_slop_empty_emphasis_fail() -> None:
    text = "매우 중요합니다. 핵심적입니다. 가장 중요한 것은 매우 핵심입니다."
    assert check_slop_empty_emphasis(text)["passed"] is False


def test_slop_monotony_pass() -> None:
    text = "A는 B입니다. C를 합시다. D가 됩니다."
    assert check_slop_monotony(text)["passed"] is True


def test_slop_monotony_fail() -> None:
    text = "A입니다. B입니다. C입니다. D입니다. E입니다."
    assert check_slop_monotony(text)["passed"] is False


def test_slop_superlatives_pass() -> None:
    assert check_slop_superlatives("좋은 도구입니다.")["passed"] is True


def test_slop_superlatives_fail() -> None:
    text = "최고의 도구이자 유일한 방법이며 가장 좋은 선택입니다."
    assert check_slop_superlatives(text)["passed"] is False


def test_readability_normal() -> None:
    text = (
        "트랜스포머 아키텍처는 자연어 처리의 핵심 기술입니다. "
        "이 모델은 어텐션 메커니즘을 활용하여 긴 문맥을 효과적으로 처리합니다. "
        "특히 셀프 어텐션은 입력 시퀀스 내의 모든 위치 간 관계를 동시에 계산합니다."
    )
    result = check_readability(text)
    assert result["passed"] is True


def test_readability_too_long() -> None:
    text = ("가" * 100 + ". ") * 5
    result = check_readability(text)
    assert result["passed"] is False


def test_keyword_density_pass() -> None:
    content = "AI는 중요한 기술입니다. " * 30 + "가" * 3000
    keywords = ["AI"]
    result = check_keyword_density(content, keywords)
    assert result["passed"] is True
    assert result["category"] == "seo"


def test_keyword_density_too_high() -> None:
    content = "AI " * 500
    keywords = ["AI"]
    result = check_keyword_density(content, keywords)
    assert result["passed"] is False


def test_keyword_density_no_keywords() -> None:
    result = check_keyword_density("본문입니다.", [])
    assert result["passed"] is False


def test_heading_keyword_pass() -> None:
    content = "## AI의 개념\n## AI 활용 사례\n## 결론"
    keywords = ["AI"]
    result = check_heading_keyword(content, keywords)
    assert result["passed"] is True


def test_heading_keyword_fail() -> None:
    content = "## 들어가며\n## 마치며\n## 기타"
    keywords = ["AI", "인공지능"]
    result = check_heading_keyword(content, keywords)
    assert result["passed"] is False


def test_image_alt_pass() -> None:
    content = "![AI 아키텍처](img.png)\n![모델 구조](model.png)"
    result = check_image_alt(content)
    assert result["passed"] is True


def test_image_alt_fail() -> None:
    content = "![](img.png)\n![AI 구조](model.png)"
    result = check_image_alt(content)
    assert result["passed"] is False


def test_image_alt_no_images() -> None:
    result = check_image_alt("이미지 없는 본문입니다.")
    assert result["passed"] is True


def test_definition_patterns_pass() -> None:
    content = "AI란 인공지능을 의미합니다. 즉, 기계가 학습하는 것이다."
    result = check_definition_patterns(content)
    assert result["passed"] is True


def test_definition_patterns_fail() -> None:
    content = "좋은 기술이 있습니다. 사용해 봅시다."
    result = check_definition_patterns(content)
    assert result["passed"] is False


def test_comparison_tables_pass() -> None:
    content = "비교 분석입니다. <table><tr><td>A</td></tr></table>"
    result = check_comparison_tables(content)
    assert result["passed"] is True


def test_comparison_tables_fail() -> None:
    content = "A vs B 비교입니다. 차이점은 명확합니다. 장단점을 살펴봅시다."
    result = check_comparison_tables(content)
    assert result["passed"] is False


def test_quantitative_data_pass() -> None:
    content = "처리 속도 30% 향상. 메모리 2GB 사용. 응답 시간 50ms."
    result = check_quantitative_data(content)
    assert result["passed"] is True


def test_quantitative_data_fail() -> None:
    content = "좋은 성능을 보여줍니다. 빠릅니다."
    result = check_quantitative_data(content)
    assert result["passed"] is False


def test_ai_tell_words_pass() -> None:
    result = check_ai_tell_words("일반적인 기술 문서입니다.")
    assert result["passed"] is True


def test_ai_tell_words_fail() -> None:
    text = (
        "살펴보겠습니다. 알아보겠습니다. 확인해 보겠습니다. "
        "다루어 보겠습니다. 알아보도록 하겠습니다."
    )
    result = check_ai_tell_words(text)
    assert result["passed"] is False


def test_burstiness_pass() -> None:
    text = (
        "짧다. 이것은 아주 긴 문장으로 다양한 내용을 포함하고 있습니다. "
        "중간. 또 다른 긴 문장이 여기 있다. 끝."
    )
    result = check_burstiness(text)
    assert result["category"] == "geo"


def test_burstiness_uniform_fail() -> None:
    text = ". ".join(["동일길이문장" * 3] * 10) + "."
    result = check_burstiness(text)
    assert result["category"] == "geo"


def _checked(content: str) -> dict[str, dict]:
    target = CheckTarget(
        content=content,
        sections=split_sections(content),
        title="AI란 무엇인가?",
        seo_keywords=["AI"],
        spec=DEFAULT_SPEC,
        plan=DEFAULT_SPEC.plan(),
    )
    return {result["item"]: result for result in run_rule_checks(target)}


def test_every_rule_reports_once() -> None:
    assert len(_checked(GOOD_CONTENT)) == len(RULES)


@pytest.mark.parametrize(
    ("item", "bad", "sections"),
    [
        ("AI가 자주 쓰는 표현", "알아보겠습니다. " * 5, [1]),
        ("HTML 표 사용", "| a | b |\n|---|---|\n| 1 | 2 |", [1]),
        ("이미지 설명(alt)", "![](images/a.png)", [1]),
    ],
)
def test_failed_rule_points_at_the_section_to_fix(
    item: str, bad: str, sections: list[int]
) -> None:
    result = _checked(f"## 하나\n\n본문입니다.\n\n## 둘\n\n{bad}\n\n## 셋\n\n끝입니다.")
    [found] = [value for name, value in result.items() if name.startswith(item)]
    assert (found["passed"], found["sections"]) == (False, sections)


def test_rules_about_the_approved_outline_ask_for_no_rewrite() -> None:
    """제목과 섹션 구성은 사람이 검수에서 정했다. 섹션을 고쳐 써도 풀리지 않는다."""
    results = _checked("## 하나\n\n본문입니다.")
    for name in ("섹션 수 검증", "도입 섹션 존재", "마무리 섹션 존재"):
        [result] = [value for item, value in results.items() if item.startswith(name)]
        assert result["passed"] is False
        assert "sections" not in result


def test_keyword_density_points_at_sections_on_the_wrong_side() -> None:
    crowded = _checked("## 하나\n\n" + "AI " * 80 + "\n\n## 둘\n\n" + "가" * 300)
    assert crowded["키워드 밀도 (0.5~2.5%)"]["sections"] == [0]
    sparse = _checked("## 하나\n\n" + "가" * 900 + "\n\n## 둘\n\nAI 는 " + "가" * 100)
    assert sparse["키워드 밀도 (0.5~2.5%)"]["sections"] == [0]
