import { describe, expect, it } from "vitest";
import { jumpToSection, plainHeading, sectionHeadings } from "../sections";

describe("sectionHeadings", () => {
  it("코드 안의 ## 은 섹션으로 세지 않는다", () => {
    const content = "# 제목\n\n## 1. 들어가며\n\n```bash\n## 설치\n```\n\n### 소제목\n\n## 마치며\n";
    expect(sectionHeadings(content)).toEqual(["들어가며", "마치며"]);
    expect(sectionHeadings("")).toEqual([]);
  });

  it("제목 앞의 번호만 뗀다", () => {
    expect(plainHeading("3. RAG 2.0 이란")).toBe("RAG 2.0 이란");
  });
});

describe("jumpToSection", () => {
  it("번호에 맞는 제목으로 초점을 옮기고, 없는 번호는 그냥 둔다", () => {
    const body = document.createElement("div");
    body.innerHTML = "<h2>하나</h2><p>글</p><h2>둘</h2>";
    document.body.append(body);
    HTMLElement.prototype.scrollIntoView ??= () => undefined;
    jumpToSection(body, 2);
    expect(document.activeElement?.textContent).toBe("둘");
    jumpToSection(body, 9);
    jumpToSection(null, 1);
    expect(document.activeElement?.textContent).toBe("둘");
    body.remove();
  });
});
