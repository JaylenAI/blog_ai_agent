/** 서버가 준 시각을 이 PC 의 시간대로 적는다. 서버는 늘 UTC 임을 밝혀(Z) 보낸다. */
const LOCALE = "ko-KR";

const dateTime = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const date = new Intl.DateTimeFormat(LOCALE);
const clock = new Intl.DateTimeFormat(LOCALE, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function formatDateTime(at: string): string {
  return dateTime.format(new Date(at));
}

export function formatDate(at: string): string {
  return date.format(new Date(at));
}

export function formatClock(at: string | number): string {
  return clock.format(new Date(at));
}
