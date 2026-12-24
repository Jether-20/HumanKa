import { TaskStatus } from "@/generated/prisma/enums";
import type { TaskEventType } from "@/generated/prisma/enums";

/* -------------------------------------------------------------------------- */
/*                                   Inputs                                    */
/* -------------------------------------------------------------------------- */

export type InsightTask = {
  id: string;
  createdAt: Date;
  dueDate: Date | null;
  estimateMinutes: number | null;
};

export type InsightEvent = {
  taskId: string;
  type: TaskEventType;
  payload: unknown;
  createdAt: Date;
};

export type InsightsInput = {
  tasks: InsightTask[];
  events: InsightEvent[];
  /** IANA zone. Day and hour boundaries are meaningless without it. */
  timeZone: string;
  now: Date;
};

export type InsightViz =
  | { kind: "meter"; percent: number }
  | {
      kind: "compare";
      rows: { name: string; value: string; percent: number; muted?: boolean }[];
    };

export type Insight = { key: string; label: string } & (
  | { ready: true; value: string; sentence: string; viz?: InsightViz }
  | { ready: false; needs: string }
);

export type InsightsReport = {
  historyDays: number;
  insights: Insight[];
};

/**
 * Below this, a median or a percentage is describing noise rather than a habit.
 * The landing page promises the app will say so instead of showing a number, so
 * each insight reports what it is still missing.
 */
export const MIN_SAMPLE = 5;
const DAY_MS = 86_400_000;
/** A task started this far into its available time counts as a late start. */
const LATE_START_FRACTION = 0.8;
/** "After 10 PM", in the user's own zone. */
const LATE_HOUR = 22;
const LATE_NIGHT_WINDOW_DAYS = 30;

// Estimates remain in historical tasks, but the current board no longer uses
// the old estimate formatter. Keep its display here for those analytics.
function formatEstimate(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${remainder}m`;
  if (remainder === 0) return `${hours}h`;
  return `${hours}h ${remainder}m`;
}

/* -------------------------------------------------------------------------- */
/*                              Zone-aware helpers                             */
/* -------------------------------------------------------------------------- */

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Local calendar day as `YYYY-MM-DD`, plus the local hour, for one instant. */
function zoned(date: Date, timeZone: string): { day: string; hour: number } {
  const parts = formatterFor(timeZone).formatToParts(date);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  return {
    day: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
  };
}

/** `YYYY-MM` in the user's zone, for month-over-month comparisons. */
function monthKey(date: Date, timeZone: string): string {
  return zoned(date, timeZone).day.slice(0, 7);
}

function shiftMonth(key: string, months: number): string {
  const [year, month] = key.split("-").map(Number);
  const index = year * 12 + (month - 1) + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/* -------------------------------------------------------------------------- */
/*                                  Utilities                                  */
/* -------------------------------------------------------------------------- */

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

/** 3.5 days -> "3d 12h", 80 minutes -> "1h 20m", 45 seconds -> "0m". */
export function formatSpan(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;

  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
  return `${rest}m`;
}

/** English plural for a count, so a sentence never reads "1 deadlines". */
export function plural(count: number, noun: string): string {
  return count === 1 ? noun : `${noun}s`;
}

export function shortfall(label: string, have: number): string {
  return `needs ${MIN_SAMPLE} ${label} — you have ${have}`;
}

/* -------------------------------------------------------------------------- */
/*                             Per-task timelines                              */
/* -------------------------------------------------------------------------- */

type Span = { from: Date; to: Date };

type Timeline = {
  task: InsightTask;
  firstStartedAt: Date | null;
  /**
   * The due date the task carried when it was created. The log stores each
   * change as `{ from, to }`, so the earliest change's `from` is the original;
   * with no changes the current value has always been the value.
   */
  dueAtCreation: Date | null;
  /** Closed In Progress spans only — an open one has no length yet. */
  inProgressSpans: Span[];
};

function asRecord(payload: unknown): Record<string, unknown> {
  return payload && typeof payload === "object"
    ? (payload as Record<string, unknown>)
    : {};
}

function buildTimelines(input: InsightsInput): Timeline[] {
  const byTask = new Map<string, InsightEvent[]>();
  for (const event of input.events) {
    const list = byTask.get(event.taskId);
    if (list) list.push(event);
    else byTask.set(event.taskId, [event]);
  }

  return input.tasks.map((task) => {
    const events = (byTask.get(task.id) ?? []).sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
    );

    let firstStartedAt: Date | null = null;
    let dueAtCreation: Date | null = task.dueDate;
    let sawDueChange = false;
    const inProgressSpans: Span[] = [];
    let openedAt: Date | null = null;

    for (const event of events) {
      const payload = asRecord(event.payload);

      if (event.type === "DUE_DATE_CHANGED" && !sawDueChange) {
        sawDueChange = true;
        const from = payload.from;
        dueAtCreation =
          typeof from === "string" ? new Date(`${from}T00:00:00.000Z`) : null;
      }

      if (event.type === "MOVED") {
        if (payload.to === TaskStatus.IN_PROGRESS) {
          if (!firstStartedAt) firstStartedAt = event.createdAt;
          openedAt = event.createdAt;
        } else if (payload.from === TaskStatus.IN_PROGRESS && openedAt) {
          inProgressSpans.push({ from: openedAt, to: event.createdAt });
          openedAt = null;
        }
      }
    }

    return { task, firstStartedAt, dueAtCreation, inProgressSpans };
  });
}

/* -------------------------------------------------------------------------- */
/*                                  Insights                                   */
/* -------------------------------------------------------------------------- */

function deadlineProximity(timelines: Timeline[]): Insight {
  const base = { key: "deadline-proximity", label: "Deadline proximity" };

  const candidates = timelines.filter(
    (line) =>
      line.firstStartedAt !== null &&
      line.dueAtCreation !== null &&
      line.dueAtCreation.getTime() > line.task.createdAt.getTime()
  );

  if (candidates.length < MIN_SAMPLE) {
    return {
      ...base,
      ready: false,
      needs: shortfall("started tasks that had a deadline", candidates.length),
    };
  }

  const late = candidates.filter((line) => {
    const created = line.task.createdAt.getTime();
    const available = line.dueAtCreation!.getTime() - created;
    return (line.firstStartedAt!.getTime() - created) / available >=
      LATE_START_FRACTION;
  });

  const percent = Math.round((late.length / candidates.length) * 100);

  return {
    ...base,
    ready: true,
    value: `${percent}%`,
    sentence: `You started ${percent}% of your ${candidates.length} tasks with a deadline in the final 20% of their available time.`,
    viz: { kind: "meter", percent },
  };
}

function timeToFirstTouch(timelines: Timeline[]): Insight {
  const base = { key: "first-touch", label: "Time to first touch" };

  const waits = timelines
    .filter((line) => line.firstStartedAt !== null)
    .map((line) => line.firstStartedAt!.getTime() - line.task.createdAt.getTime())
    .filter((ms) => ms >= 0);

  if (waits.length < MIN_SAMPLE) {
    return { ...base, ready: false, needs: shortfall("started tasks", waits.length) };
  }

  const value = formatSpan(median(waits));

  return {
    ...base,
    ready: true,
    value,
    sentence: `Your median task sits in To Do for ${value} before you first touch it.`,
  };
}

/** Local days on which a task was in In Progress at any point. */
function inProgressDays(
  timelines: Timeline[],
  input: InsightsInput
): Map<string, Set<string>> {
  const days = new Map<string, Set<string>>();

  for (const line of timelines) {
    for (const span of line.inProgressSpans) {
      for (
        let cursor = span.from.getTime();
        cursor <= span.to.getTime();
        cursor += DAY_MS
      ) {
        const key = zoned(new Date(cursor), input.timeZone).day;
        const set = days.get(key) ?? new Set<string>();
        set.add(line.task.id);
        days.set(key, set);
      }
      // A span shorter than a day still lands on its closing day.
      const closing = zoned(span.to, input.timeZone).day;
      const set = days.get(closing) ?? new Set<string>();
      set.add(line.task.id);
      days.set(closing, set);
    }
  }

  return days;
}

function concurrentLoad(
  timelines: Timeline[],
  input: InsightsInput,
  historyDays: number
): Insight {
  const base = { key: "concurrent-load", label: "Concurrent load" };
  const days = inProgressDays(timelines, input);

  if (days.size < MIN_SAMPLE) {
    return {
      ...base,
      ready: false,
      needs: shortfall("days with work in progress", days.size),
    };
  }

  let peakDay = "";
  let peak = 0;
  for (const [day, ids] of days) {
    if (ids.size > peak) {
      peak = ids.size;
      peakDay = day;
    }
  }

  // Days with nothing in progress are part of the typical day, so they count
  // toward the median rather than being quietly dropped.
  const counts: number[] = [];
  const today = zoned(input.now, input.timeZone).day;
  for (let back = 0; back < historyDays; back += 1) {
    const day = zoned(
      new Date(input.now.getTime() - back * DAY_MS),
      input.timeZone
    ).day;
    if (day > today) continue;
    counts.push(days.get(day)?.size ?? 0);
  }

  const typical = Math.round(median(counts));
  const label = new Date(`${peakDay}T12:00:00.000Z`).toLocaleDateString(
    "en-US",
    { timeZone: "UTC", month: "short", day: "numeric" }
  );

  return {
    ...base,
    ready: true,
    value: String(peak),
    sentence: `You had ${peak} ${plural(peak, "task")} in progress on ${label}. Your ${historyDays}-day median is ${typical}.`,
    viz: {
      kind: "compare",
      rows: [
        { name: label, value: String(peak), percent: 100 },
        {
          name: `${historyDays}-day median`,
          value: String(typical),
          percent: peak > 0 ? Math.round((typical / peak) * 100) : 0,
          muted: true,
        },
      ],
    },
  };
}

function deadlineDrift(input: InsightsInput): Insight {
  const base = { key: "deadline-drift", label: "Deadline drift" };

  // Only a move to a later date counts. Setting a date that was previously
  // empty is not a push, and neither is pulling one forward.
  const pushes = input.events.filter((event) => {
    if (event.type !== "DUE_DATE_CHANGED") return false;
    const { from, to } = asRecord(event.payload);
    return typeof from === "string" && typeof to === "string" && to > from;
  });

  if (pushes.length === 0) {
    return {
      ...base,
      ready: false,
      needs: "needs at least one deadline moved later — you have none",
    };
  }

  const thisMonth = monthKey(input.now, input.timeZone);
  const lastMonth = shiftMonth(thisMonth, -1);
  const count = (key: string) =>
    pushes.filter((event) => monthKey(event.createdAt, input.timeZone) === key)
      .length;

  const current = count(thisMonth);
  const previous = count(lastMonth);
  const direction =
    current > previous ? "up" : current < previous ? "down" : "unchanged";
  const highest = Math.max(current, previous, 1);

  return {
    ...base,
    ready: true,
    value: String(current),
    sentence: `You moved ${current} ${plural(current, "deadline")} later this month, ${direction} from ${previous} last month.`,
    viz: {
      kind: "compare",
      rows: [
        {
          name: "This month",
          value: String(current),
          percent: Math.round((current / highest) * 100),
        },
        {
          name: "Last month",
          value: String(previous),
          percent: Math.round((previous / highest) * 100),
          muted: true,
        },
      ],
    },
  };
}

function lateNightActivity(
  input: InsightsInput,
  historyDays: number
): Insight {
  const base = { key: "late-night", label: "Late-night activity" };
  const window = Math.min(LATE_NIGHT_WINDOW_DAYS, historyDays);

  if (window < MIN_SAMPLE) {
    return {
      ...base,
      ready: false,
      needs: shortfall("days of history", window),
    };
  }

  const active = new Set<string>();
  const late = new Set<string>();
  for (const event of input.events) {
    const { day, hour } = zoned(event.createdAt, input.timeZone);
    active.add(day);
    if (hour >= LATE_HOUR) late.add(day);
  }

  let lateDays = 0;
  let quietDays = 0;
  for (let back = 0; back < window; back += 1) {
    const day = zoned(
      new Date(input.now.getTime() - back * DAY_MS),
      input.timeZone
    ).day;
    if (late.has(day)) lateDays += 1;
    if (!active.has(day)) quietDays += 1;
  }

  const quiet =
    quietDays === 0
      ? "had no zero-activity days"
      : `had ${quietDays} zero-activity ${plural(quietDays, "day")}`;

  return {
    ...base,
    ready: true,
    value: `${lateDays} / ${window}`,
    sentence: `You logged activity after 10 PM on ${lateDays} of the last ${window} days, and ${quiet}.`,
    viz: { kind: "meter", percent: Math.round((lateDays / window) * 100) },
  };
}

function timeInProgress(timelines: Timeline[]): Insight {
  const base = { key: "time-in-progress", label: "Time in progress" };

  const candidates = timelines.filter(
    (line) =>
      line.task.estimateMinutes !== null && line.inProgressSpans.length > 0
  );

  if (candidates.length < MIN_SAMPLE) {
    return {
      ...base,
      ready: false,
      needs: shortfall("estimated tasks that left In Progress", candidates.length),
    };
  }

  const estimate = median(
    candidates.map((line) => line.task.estimateMinutes!)
  );
  const actual = median(
    candidates.map((line) =>
      line.inProgressSpans.reduce(
        (total, span) => total + (span.to.getTime() - span.from.getTime()),
        0
      )
    )
  );

  const estimateMs = estimate * 60_000;
  const multiple = estimateMs > 0 ? actual / estimateMs : 0;
  const highest = Math.max(actual, estimateMs, 1);

  return {
    ...base,
    ready: true,
    value: `${multiple.toFixed(1)}×`,
    sentence: `Tasks you estimate at ${formatEstimate(Math.round(estimate))} sit in In Progress for ${formatSpan(actual)}. That is wall-clock time on the board, not time worked.`,
    viz: {
      kind: "compare",
      rows: [
        {
          name: "Estimated",
          value: formatEstimate(Math.round(estimate)),
          percent: Math.round((estimateMs / highest) * 100),
          muted: true,
        },
        {
          name: "On the board",
          value: formatSpan(actual),
          percent: Math.round((actual / highest) * 100),
        },
      ],
    },
  };
}

/* -------------------------------------------------------------------------- */

export function computeInsights(input: InsightsInput): InsightsReport {
  const earliest = input.events.reduce<number | null>(
    (oldest, event) =>
      oldest === null || event.createdAt.getTime() < oldest
        ? event.createdAt.getTime()
        : oldest,
    null
  );

  const historyDays =
    earliest === null
      ? 0
      : Math.max(1, Math.floor((input.now.getTime() - earliest) / DAY_MS) + 1);

  const timelines = buildTimelines(input);

  return {
    historyDays,
    insights: [
      deadlineProximity(timelines),
      timeToFirstTouch(timelines),
      concurrentLoad(timelines, input, historyDays),
      deadlineDrift(input),
      lateNightActivity(input, historyDays),
      timeInProgress(timelines),
    ],
  };
}
