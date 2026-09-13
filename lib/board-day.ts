const DAY_MS = 86_400_000;
// The board uses Asia/Manila (UTC+08:00, without daylight saving time).
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

export function boardDayStart(now = new Date()): Date {
  return new Date(
    Math.floor((now.getTime() + MANILA_OFFSET_MS) / DAY_MS) * DAY_MS -
      MANILA_OFFSET_MS
  );
}

export function nextBoardDayStart(now = new Date()): Date {
  return new Date(boardDayStart(now).getTime() + DAY_MS);
}
