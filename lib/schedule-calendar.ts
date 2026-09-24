import { format, parse, parseISO } from "date-fns";

const DAY_MS = 24 * 60 * 60 * 1000;

export function formatScheduleTime(time: string): string {
  return format(parse(time, "HH:mm", new Date()), "h:mm a");
}

export function formatScheduleTimeRange(start: string, end: string | null): string {
  return end ? `${formatScheduleTime(start)} – ${formatScheduleTime(end)}` : formatScheduleTime(start);
}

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
  const first = parseISO(days[0]);
  const last = parseISO(days[days.length - 1]);
  const firstMonth = format(first, "MMM");
  const lastMonth = format(last, "MMM");
  return firstMonth === lastMonth
    ? `${firstMonth} ${format(first, "d")}–${format(last, "d")}, ${format(last, "yyyy")}`
    : `${firstMonth} ${format(first, "d")} – ${lastMonth} ${format(last, "d")}, ${format(last, "yyyy")}`;
}
