import type { TaskStatus } from "@/generated/prisma/enums";
import { calendarDayKey } from "@/lib/calendar";
import { formatSpan, median, MIN_SAMPLE, plural, shortfall, type Insight } from "@/lib/insights";
import { minutes } from "@/lib/routine";

/**
 * What the time boxes say about planning: consistency, overruns,
 * procrastination, and planning accuracy. Days and times are Asia/Manila, like the boxes themselves.
 */

export type InsightBox = {
  itemId: string;
  date: Date;
  plannedStart: string;
  plannedEnd: string;
  estimateMinutes: number | null;
  createdAt: Date;
  task: { status: TaskStatus; completedAt: Date | null };
  workSessions: { elapsedMs: number; pendingMs: number }[];
};

type FinishedBox = InsightBox & { task: { completedAt: Date } };

function dayKey(box: InsightBox): string {
  return box.date.toISOString().slice(0, 10);
}

function plannedEndAt(box: InsightBox): number {
  return Date.parse(`${dayKey(box)}T${box.plannedEnd}:00+08:00`);
}

function isFinished(box: InsightBox): box is FinishedBox {
  return box.task.status === "COMPLETED" && box.task.completedAt !== null;
}

function groupBy<K>(boxes: InsightBox[], key: (box: InsightBox) => K): InsightBox[][] {
  const groups = new Map<K, InsightBox[]>();
  for (const box of boxes) {
    const group = groups.get(key(box));
    if (group) group.push(box);
    else groups.set(key(box), [box]);
  }
  return [...groups.values()];
}

/** Unfinished boxes stay on the board, so one may be finished on a later day than planned. */
function isFinishedOnDay(box: InsightBox): boolean {
  return isFinished(box) && calendarDayKey(box.task.completedAt) <= dayKey(box);
}

/** Today is left out: it can still be finished. Days without a plan never count. */
function consistency(boxes: InsightBox[], now: Date): Insight {
  const base = { key: "box-consistency", label: "Consistency" };
  const today = calendarDayKey(now);
  const days = groupBy(boxes.filter((box) => dayKey(box) < today), dayKey);
  if (days.length < MIN_SAMPLE) {
    return { ...base, ready: false, needs: shortfall("past days with a plan", days.length) };
  }

  // Per item, so a box that was removed and planned again that day counts once.
  const complete = days.filter((day) =>
    groupBy(day, (box) => box.itemId).every((attempts) => attempts.some(isFinishedOnDay))).length;
  return {
    ...base,
    ready: true,
    value: `${complete} / ${days.length}`,
    sentence: `You finished every planned box the same day on ${complete} of the ${days.length} days you made a plan. Days without a plan are not counted.`,
    viz: { kind: "meter", percent: Math.round((complete / days.length) * 100) },
  };
}

/**
 * Finished boxes with a verified timer; the rest have no known actual time.
 * Whole minutes, so this agrees with the result shown on the box.
 */
function timedBoxes(boxes: InsightBox[]) {
  return boxes
    .filter((box) => isFinished(box) && box.workSessions.length > 0 && box.workSessions.every((session) => session.pendingMs === 0))
    .map((box) => {
      const planned = minutes(box.plannedEnd) - minutes(box.plannedStart);
      return {
        planned,
        estimate: box.estimateMinutes ?? planned,
        actual: Math.round(box.workSessions.reduce((sum, session) => sum + session.elapsedMs, 0) / 60_000),
        createdAt: box.createdAt,
      };
    });
}

/** Recent boxes only, so the factor follows a habit that changes. */
const ACCURACY_WINDOW = 20;
/** Closer than this is good planning, not a pattern worth correcting. */
const UNDERESTIMATE_FROM = 1.1;

function accuracy(boxes: InsightBox[]) {
  const recent = timedBoxes(boxes).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, ACCURACY_WINDOW);
  return { count: recent.length, factor: median(recent.map((box) => box.actual / box.estimate)) };
}

export type Underestimate = { factor: number; count: number };

/** How much longer boxes take than guessed, or null without enough data or a clear habit. */
export function underestimate(boxes: InsightBox[]): Underestimate | null {
  const { count, factor } = accuracy(boxes);
  return count >= MIN_SAMPLE && factor >= UNDERESTIMATE_FROM ? { count, factor } : null;
}

function planningAccuracy(boxes: InsightBox[]): Insight {
  const base = { key: "box-accuracy", label: "Planning accuracy" };
  const { count, factor } = accuracy(boxes);
  if (count < MIN_SAMPLE) {
    return { ...base, ready: false, needs: shortfall("finished boxes with a focus timer", count) };
  }
  return {
    ...base,
    ready: true,
    value: `${factor.toFixed(1)}×`,
    sentence: `Your last ${count} timed boxes typically took ${factor.toFixed(1)}× the time you guessed. ${factor >= UNDERESTIMATE_FROM ? "Today's Plan suggests longer boxes to match." : "Your guesses leave enough time."}`,
  };
}

function overruns(boxes: InsightBox[]): Insight {
  const base = { key: "box-overruns", label: "Overruns" };
  const excess = timedBoxes(boxes).map((box) => box.actual - box.planned);
  if (excess.length < MIN_SAMPLE) {
    return { ...base, ready: false, needs: shortfall("finished boxes with a focus timer", excess.length) };
  }

  const over = excess.filter((value) => value > 0);
  return {
    ...base,
    ready: true,
    value: `${over.length} / ${excess.length}`,
    sentence: over.length === 0
      ? `None of your ${excess.length} timed boxes went past the time you planned.`
      : `${over.length} of your ${excess.length} timed boxes went past the time you planned, typically by ${formatSpan(median(over) * 60_000)}.`,
    viz: { kind: "meter", percent: Math.round((over.length / excess.length) * 100) },
  };
}

/** Tasks finished after their first planned end, or planned on more than one day. */
function procrastination(boxes: InsightBox[]): Insight {
  const base = { key: "box-procrastination", label: "Procrastination" };
  const tasks = groupBy(boxes, (box) => box.itemId).map((attempts) => {
    const firstEnd = Math.min(...attempts.map(plannedEndAt));
    return {
      finished: attempts.some(isFinished),
      late: attempts.some((box) => isFinished(box) && box.task.completedAt.getTime() > firstEnd),
      moved: new Set(attempts.map(dayKey)).size > 1,
    };
  }).filter((task) => task.finished || task.moved);
  if (tasks.length < MIN_SAMPLE) {
    return { ...base, ready: false, needs: shortfall("planned tasks that were finished or moved", tasks.length) };
  }

  const late = tasks.filter((task) => task.late).length;
  const moved = tasks.filter((task) => task.moved).length;
  const percent = Math.round((tasks.filter((task) => task.late || task.moved).length / tasks.length) * 100);
  return {
    ...base,
    ready: true,
    value: `${percent}%`,
    sentence: `Of ${tasks.length} planned tasks, ${late} ${late === 1 ? "was" : "were"} finished after ${late === 1 ? "its" : "their"} first planned time and ${moved} ${plural(moved, "task")} ${moved === 1 ? "was" : "were"} planned on more than one day. A task can be both.`,
    viz: { kind: "meter", percent },
  };
}

export function computeTimeBoxInsights(boxes: InsightBox[], now: Date): Insight[] {
  return [consistency(boxes, now), overruns(boxes), procrastination(boxes), planningAccuracy(boxes)];
}
