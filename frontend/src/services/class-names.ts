/** 조건에 맞는 클래스 이름만 잇는다. */
export function classNames(...names: readonly (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(" ");
}
