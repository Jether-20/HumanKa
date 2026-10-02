import { calendarDayKey } from "@/lib/calendar";

/**
 * `dueDate` is a Postgres `DATE`, which Prisma hands back as midnight UTC.
 * Formatting it in the server's local zone would show the previous day for
 * anywhere behind UTC, so both helpers below pin the zone to UTC.
 */
export function formatDueDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

/** `YYYY-MM-DD`, the value an `<input type="date">` expects. */
export function dueDateInputValue(date: Date | null): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

/** `18:30` -> `6:30 PM`. */
export function formatDueTime(time: string): string {
  const [hourValue, minute] = time.split(":");
  const hour = Number(hourValue);
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minute} ${hour < 12 ? "AM" : "PM"}`;
}

/** Whole days from today (UTC) to `date`. Negative once the date has passed. */
export function daysUntilDue(date: Date, now = new Date()): number {
  const startOfToday = new Date(`${calendarDayKey(now)}T00:00:00.000Z`).getTime();
  return Math.round((date.getTime() - startOfToday) / 86_400_000);
}
