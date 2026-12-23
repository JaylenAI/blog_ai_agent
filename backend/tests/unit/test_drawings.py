from app.publishers.drawings import find_diagrams


def test_no_diagrams() -> None:
    assert find_diagrams("본문만 있다\n\n```python\nx = 1\n```") == []


def test_diagrams_are_numbered_in_order() -> None:
    found = find_diagrams("```mermaid\ngraph TD\n```\n\n글\n\n```mermaid\ngraph LR\n```")

    assert [(d.name, d.code) for d in found] == [
        ("다이어그램 1", "graph TD"),
        ("다이어그램 2", "graph LR"),
    ]
    assert found[0].key != found[1].key


def test_key_follows_the_code_not_the_position() -> None:
    first = find_diagrams("```mermaid\ngraph TD\n```")[0]
    moved = find_diagrams("```mermaid\ngraph LR\n```\n\n- 목록\n\n  ```mermaid\n  graph TD\n  ```")

    assert moved[1].key == first.key
