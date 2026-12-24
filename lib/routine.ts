/**
 * The daily-living routine: repeating time blocks per weekday, in Asia/Manila
 * wall-clock time like the rest of the board. Pure functions only, so the
 * board card can re-run them every minute on the client.
 */

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Monday-first, matching the Schedule week. Values follow Date#getUTCDay. */
export const ROUTINE_WEEKDAYS = [
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
  { value: 0, short: "Sun", label: "Sunday" },
] as const;

export type RoutineBlock = {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  days: number[];
};

export function minutes(time: string): number {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
}

/** An end at or before the start means the block runs past midnight. */
export function isOvernight(block: Pick<RoutineBlock, "startTime" | "endTime">): boolean {
  return block.endTime <= block.startTime;
}

export function manilaWeekday(now: Date): number {
  return new Date(now.getTime() + MANILA_OFFSET_MS).getUTCDay();
}

export function manilaMinutes(now: Date): number {
  const shifted = new Date(now.getTime() + MANILA_OFFSET_MS);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

/** The blocks that start on a weekday, earliest first. */
export function routineForDay<T extends RoutineBlock>(blocks: T[], weekday: number): T[] {
  return blocks
    .filter((block) => block.days.includes(weekday))
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title));
}

/**
 * What the routine says right now: the block in progress (including last
 * night's overnight block still running), the next one to start, and today's
 * full list. `next` falls through to tomorrow's first block after the last
 * one of today has started.
 */
export function routineNow<T extends RoutineBlock>(blocks: T[], now: Date) {
  const weekday = manilaWeekday(now);
  const yesterday = (weekday + 6) % 7;
  const tomorrow = (weekday + 1) % 7;
  const current = manilaMinutes(now);
  const today = routineForDay(blocks, weekday);

  const startedToday = today.filter((block) => minutes(block.startTime) <= current
    && (isOvernight(block) || current < minutes(block.endTime)));
  const fromLastNight = routineForDay(blocks, yesterday)
    .filter((block) => isOvernight(block) && current < minutes(block.endTime));
  // A block that started today outranks last night's; the latest start wins.
  const running = startedToday.at(-1) ?? fromLastNight.at(-1) ?? null;

  const laterToday = today.find((block) => minutes(block.startTime) > current);
  const firstTomorrow = routineForDay(blocks, tomorrow)[0];
  const next = laterToday ? { block: laterToday, tomorrow: false }
    : firstTomorrow ? { block: firstTomorrow, tomorrow: true }
      : null;

  return { weekday, today, current: running, next };
}
