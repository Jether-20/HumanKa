const DAY_MS = 24 * 60 * 60 * 1000;

export function weekStart(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export function weekDays(start: string): string[] {
  const date = new Date(`${start}T00:00:00.000Z`);
  return Array.from({ length: 7 }, () => {
    const key = date.toISOString().slice(0, 10);
    date.setTime(date.getTime() + DAY_MS);
    return key;
  });
}

export function shiftWeek(start: string, amount: number): string {
  const date = new Date(`${start}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount * 7);
  return date.toISOString().slice(0, 10);
}

export function formatWeekRange(days: string[]): string {
  const first = new Date(`${days[0]}T00:00:00.000Z`);
  const last = new Date(`${days[days.length - 1]}T00:00:00.000Z`);
  const firstMonth = first.toLocaleDateString("en-PH", { month: "short", timeZone: "UTC" });
  const lastMonth = last.toLocaleDateString("en-PH", { month: "short", timeZone: "UTC" });
  return firstMonth === lastMonth
    ? `${firstMonth} ${first.getUTCDate()}–${last.getUTCDate()}, ${last.getUTCFullYear()}`
    : `${firstMonth} ${first.getUTCDate()} – ${lastMonth} ${last.getUTCDate()}, ${last.getUTCFullYear()}`;
}
