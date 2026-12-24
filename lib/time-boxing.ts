import type { TaskPriority, TaskStatus } from "@/generated/prisma/enums";
import { isOvernight, manilaMinutes, manilaWeekday, minutes, routineForDay, type RoutineBlock } from "@/lib/routine";

/**
 * Time boxing rules: ranking a brain dump and fitting it into the day. Pure
 * functions in Asia/Manila wall-clock time, shared by the page's live preview
 * and the server action that re-checks it.
 */

export const DAILY_LIMIT_MAX = 5;
export const DEFAULT_BOX_MINUTES = 60;
export const MIN_BOX_MINUTES = 5;
export const MAX_BOX_MINUTES = 720;
/** Schedules end by 23:59 on the same day, so a box does too. */
const DAY_END = 23 * 60 + 59;
/** New boxes start on a five-minute mark. */
const START_STEP = 5;
/** Minutes a previewed start may already be in the past when it is saved. */
const START_GRACE = 5;
/** Schedules from before end times existed still need to hold some time. */
const UNKNOWN_END_MINUTES = 60;

export type Interval = { start: number; end: number };
export type Slot = Interval & { id: string };

/** A guess stretched by how long boxes really take, up to the next five minutes. */
export function stretchedLength(estimate: number, factor: number): number {
  // Trim float noise first: 50 * 1.1 is 55.00000000000001, which must stay 55.
  const exact = Number((estimate * factor).toFixed(6));
  return Math.min(MAX_BOX_MINUTES, Math.ceil(exact / 5) * 5);
}

export type RankableItem = {
  id: string;
  dueSoon: boolean | null;
  matters: boolean | null;
  /** Different days this item was already planned on. */
  timesPlanned: number;
  createdAt: Date;
};

/** Eisenhower order: 1 due and matters, 2 matters, 3 due, 4 neither; null if unanswered. */
export function quadrant(item: Pick<RankableItem, "dueSoon" | "matters">): 1 | 2 | 3 | 4 | null {
  if (item.dueSoon === null || item.matters === null) return null;
  if (item.matters) return item.dueSoon ? 1 : 2;
  return item.dueSoon ? 3 : 4;
}

export function quadrantPriority(rank: 1 | 2 | 3 | 4): TaskPriority {
  return rank === 1 ? "HIGH" : rank === 4 ? "LOW" : "MEDIUM";
}

/** Answered items only, best first. Ties: planned most often, then oldest. */
export function rankItems<T extends RankableItem>(items: T[]): T[] {
  return items
    .filter((item) => quadrant(item) !== null)
    .sort((a, b) => quadrant(a)! - quadrant(b)!
      || b.timesPlanned - a.timesPlanned
      || a.createdAt.getTime() - b.createdAt.getTime()
      || a.id.localeCompare(b.id));
}

export function timeOf(value: number): string {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

/** Everything already holding time on the Manila day of `now`, merged and in order. */
export function busyIntervals(
  routine: RoutineBlock[],
  schedules: { time: string; endTime: string | null }[],
  now: Date
): Interval[] {
  const weekday = manilaWeekday(now);
  const taken = [
    ...routineForDay(routine, weekday).map((block) => ({
      start: minutes(block.startTime),
      end: isOvernight(block) ? 24 * 60 : minutes(block.endTime),
    })),
    // Last night's overnight blocks still hold this morning.
    ...routineForDay(routine, (weekday + 6) % 7).filter(isOvernight)
      .map((block) => ({ start: 0, end: minutes(block.endTime) })),
    ...schedules.map(({ time, endTime }) => ({
      start: minutes(time),
      end: endTime ? minutes(endTime) : minutes(time) + UNKNOWN_END_MINUTES,
    })),
  ].sort((a, b) => a.start - b.start);

  const merged: Interval[] = [];
  for (const interval of taken) {
    const last = merged.at(-1);
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

/** Free gaps from now until the end of the day. `busy` must be merged. */
export function freeGaps(busy: Interval[], now: Date): Interval[] {
  let cursor = Math.ceil(manilaMinutes(now) / START_STEP) * START_STEP;
  const gaps: Interval[] = [];
  for (const interval of busy) {
    const end = Math.min(interval.start, DAY_END);
    if (end > cursor) gaps.push({ start: cursor, end });
    cursor = Math.max(cursor, interval.end);
  }
  if (cursor < DAY_END) gaps.push({ start: cursor, end: DAY_END });
  return gaps;
}

/** Puts each item, in the given order, into the first gap long enough for it. */
export function fitBoxes(items: { id: string; minutes: number }[], busy: Interval[], now: Date): { placed: Slot[]; unplaced: string[] } {
  const gaps = freeGaps(busy, now);
  const placed: Slot[] = [];
  const unplaced: string[] = [];
  for (const item of items) {
    const gap = gaps.find(({ start, end }) => end - start >= item.minutes);
    if (!gap) {
      unplaced.push(item.id);
      continue;
    }
    placed.push({ id: item.id, start: gap.start, end: gap.start + item.minutes });
    gap.start += item.minutes;
  }
  return { placed, unplaced };
}

/** Whether previewed slots still hold: not past, within the day, and free of overlaps. */
export function slotsAreFree(slots: Interval[], busy: Interval[], now: Date): boolean {
  const earliest = manilaMinutes(now) - START_GRACE;
  return slots.every((slot, index) =>
    slot.start >= earliest && slot.end > slot.start && slot.end <= DAY_END
    && [...busy, ...slots.slice(index + 1)].every((other) => slot.end <= other.start || other.end <= slot.start));
}

export function hasBoxStarted(status: TaskStatus, box: { date: Date; plannedStart: string }, now: Date): boolean {
  return status !== "TODO"
    || now.getTime() >= Date.parse(`${box.date.toISOString().slice(0, 10)}T${box.plannedStart}:00+08:00`);
}
