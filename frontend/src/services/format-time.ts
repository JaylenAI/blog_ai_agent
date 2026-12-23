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

/** 걸린 시간. 「3분 20초」, 한 시간이 넘으면 「1시간 5분」. */
export function formatDuration(seconds: number): string {
  if (seconds < 1) return "1초 미만";
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours}시간 ${minutes}분`;
  return minutes > 0 ? `${minutes}분 ${total % 60}초` : `${total}초`;
}

export function formatDateTime(at: string): string {
  return dateTime.format(new Date(at));
}

export function formatDate(at: string): string {
  return date.format(new Date(at));
}

export function formatClock(at: string | number): string {
  return clock.format(new Date(at));
}
