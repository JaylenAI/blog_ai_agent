/** 쉼표로 나눠 적은 태그. 앞에 붙인 # 과 겹치는 것은 걷어 낸다. */
export function parseTags(text: string): string[] {
  const names = text.split(",").map((name) => name.trim().replace(/^#+\s*/, ""));
  return [...new Set(names.filter(Boolean))];
}
