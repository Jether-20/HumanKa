// Match the board's Asia/Manila day boundaries, regardless of browser timezone.
const OFFSET_MS = 8 * 60 * 60 * 1000;

export function calendarDayKey(date: Date): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}
