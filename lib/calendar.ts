// Match the board's Asia/Manila day boundaries, regardless of browser timezone.
const OFFSET_MS = 8 * 60 * 60 * 1000;

export type CalendarTask = {
  id: string;
  title: string;
  notes: string | null;
  completedAt: string;
};

export function calendarDayKey(date: Date): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

export function calendarMonth(value: unknown, now = new Date()): string {
  return typeof value === "string" && /^(?:[1-9]\d{3})-(?:0[1-9]|1[0-2])$/.test(value)
    ? value
    : calendarDayKey(now).slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}

export function calendarMonthRange(month: string) {
  const next = new Date(`${month}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return {
    start: new Date(`${month}-01T00:00:00+08:00`),
    end: new Date(next.getTime() - OFFSET_MS),
  };
}

export function calendarCells(month: string): (string | null)[] {
  const first = new Date(`${month}-01T00:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7;
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const days = last.getUTCDate();
  return Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1;
    return day > 0 && day <= days ? `${month}-${String(day).padStart(2, "0")}` : null;
  });
}

export function groupCalendarTasks(tasks: CalendarTask[]): Record<string, CalendarTask[]> {
  const days: Record<string, CalendarTask[]> = {};
  // A task completed twice on one day appears once, at its latest completion.
  // Completions on different days remain visible in each day's history.
  for (const task of [...tasks].sort((a, b) => b.completedAt.localeCompare(a.completedAt))) {
    const day = calendarDayKey(new Date(task.completedAt));
    const entries = (days[day] ??= []);
    if (!entries.some((entry) => entry.id === task.id)) entries.push(task);
  }
  return days;
}
