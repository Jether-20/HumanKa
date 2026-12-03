import { formatDueTime } from "@/lib/task-format";

/**
 * The board greeting: a pure projection of today's board at a moment in time,
 * so the client can re-run it every minute and after optimistic moves.
 *
 * Times are Asia/Manila wall-clock, like the rest of the board. A task's period
 * comes from its `dueTime`, which for a scheduled task is the schedule's start.
 */

export type DayPeriod = "morning" | "afternoon" | "evening";

export const DAY_PERIODS: readonly DayPeriod[] = ["morning", "afternoon", "evening"];

const PERIOD_LABELS: Record<DayPeriod, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const MORNING_START = 5 * 60;
const AFTERNOON_START = 12 * 60;
const EVENING_START = 18 * 60;
/** "30 minutes from now" is only useful while the next task is close. */
const SOON_MINUTES = 120;

export type GreetingTask = {
  id: string;
  title: string;
  status: "TODO" | "IN_PROGRESS" | "COMPLETED";
  dueTime: string | null;
};

export type GreetingSegment = { text: string; tone?: "accent" | "strong" };

export type PlanTile = {
  period: DayPeriod;
  label: string;
  count: number;
  /** Short status under the count: "Now", "Done", "from 2:00 PM", ... */
  sub: string;
  active: boolean;
  done: boolean;
};

export type DayGreeting = {
  period: DayPeriod;
  periodLabel: string;
  title: string;
  segments: GreetingSegment[];
  /** The open task the primary action works on, earliest first. */
  next: { id: string; title: string; status: "TODO" | "IN_PROGRESS" } | null;
  total: number;
  done: number;
  /** Open or finished tasks without a time; counted in totals, not in tiles. */
  anytime: number;
  tiles: PlanTile[];
};

/** Minutes since Manila midnight. */
export function manilaMinutes(now: Date): number {
  const shifted = new Date(now.getTime() + MANILA_OFFSET_MS);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

/** Greeting period. Late night (00:00–04:59) still reads as evening. */
export function dayPeriod(now: Date): DayPeriod {
  const minutes = manilaMinutes(now);
  if (minutes >= MORNING_START && minutes < AFTERNOON_START) return "morning";
  if (minutes >= AFTERNOON_START && minutes < EVENING_START) return "afternoon";
  return "evening";
}

function timeMinutes(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

/** Bucket for a task's time. Before 5:00 AM is the start of the day: morning. */
export function taskPeriod(time: string): DayPeriod {
  const minutes = timeMinutes(time);
  if (minutes >= AFTERNOON_START && minutes < EVENING_START) return "afternoon";
  if (minutes >= EVENING_START) return "evening";
  return "morning";
}

/**
 * Where "now" sits among the plan tiles. After midnight and before morning the
 * whole day is still ahead, so no tile has passed yet (-1).
 */
function planIndex(now: Date): number {
  if (manilaMinutes(now) < MORNING_START) return -1;
  return DAY_PERIODS.indexOf(dayPeriod(now));
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function untilLabel(minutes: number): string {
  if (minutes < 60) return plural(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${plural(hours, "hour")} ${plural(rest, "minute")}` : plural(hours, "hour");
}

/** Earliest time first; tasks without a time keep board order, after timed ones. */
function byTime(a: GreetingTask, b: GreetingTask): number {
  if (a.dueTime && b.dueTime) return timeMinutes(a.dueTime) - timeMinutes(b.dueTime);
  return a.dueTime ? -1 : b.dueTime ? 1 : 0;
}

export function buildDayGreeting({
  tasks,
  now,
  firstName,
  tomorrowCount,
}: {
  tasks: GreetingTask[];
  now: Date;
  firstName: string;
  tomorrowCount: number;
}): DayGreeting {
  const period = dayPeriod(now);
  const current = planIndex(now);
  const nowMinutes = manilaMinutes(now);
  const total = tasks.length;
  const done = tasks.filter((task) => task.status === "COMPLETED").length;
  const open = tasks.filter((task) => task.status !== "COMPLETED").sort(byTime);
  // Keep working on what is already started before suggesting something new.
  const nextTask = open.find((task) => task.status === "IN_PROGRESS") ?? open[0];
  const next = nextTask && nextTask.status !== "COMPLETED"
    ? { id: nextTask.id, title: nextTask.title, status: nextTask.status }
    : null;

  const inPeriod = (task: GreetingTask, index: number) =>
    task.dueTime !== null && taskPeriod(task.dueTime) === DAY_PERIODS[index];

  const segments: GreetingSegment[] = [];
  if (total === 0) {
    segments.push({ text: "Nothing is scheduled for today. Plan your day in Schedule, or add a task to get started." });
  } else if (open.length === 0) {
    segments.push(
      { text: "All " },
      { text: plural(total, "task"), tone: "accent" },
      { text: ` ${total === 1 ? "is" : "are"} done today. Nothing left on the board — rest well.` }
    );
    if (tomorrowCount > 0) {
      segments.push(
        { text: " " },
        { text: plural(tomorrowCount, "task"), tone: "strong" },
        { text: ` ${tomorrowCount === 1 ? "is" : "are"} scheduled for tomorrow.` }
      );
    }
  } else {
    const openNow = current >= 0 ? open.filter((task) => inPeriod(task, current)).length : 0;
    const periodName = PERIOD_LABELS[DAY_PERIODS[Math.max(current, 0)]].toLowerCase();
    segments.push({ text: "You have " });
    if (openNow > 0 && openNow === open.length) {
      segments.push({ text: `${plural(openNow, "task")} this ${periodName}`, tone: "accent" });
    } else {
      segments.push({ text: plural(open.length, "task"), tone: "accent" }, { text: " today" });
      if (openNow > 0) segments.push({ text: " — " }, { text: `${openNow} this ${periodName}`, tone: "accent" });
    }
    segments.push({ text: ". " });

    if (next!.status === "IN_PROGRESS") {
      segments.push({ text: "You’re working on " }, { text: next!.title, tone: "strong" }, { text: "." });
    } else {
      segments.push({ text: done === 0 ? "First up is " : "Next is " }, { text: next!.title, tone: "strong" });
      if (nextTask!.dueTime) {
        segments.push({ text: ` at ${formatDueTime(nextTask!.dueTime)}` });
        const until = timeMinutes(nextTask!.dueTime) - nowMinutes;
        if (until > 0 && until <= SOON_MINUTES) segments.push({ text: ` — ${untilLabel(until)} from now` });
      }
      segments.push({ text: "." });
    }

    if (open.length === 1 && done > 0) {
      segments.push({ text: ` That’s the last one — ${done} of ${total} done today.` });
    } else if (current > 0) {
      const previous = tasks.filter((task) => inPeriod(task, current - 1));
      if (previous.length > 0 && previous.every((task) => task.status === "COMPLETED")) {
        segments.push({ text: ` Nice work: your ${PERIOD_LABELS[DAY_PERIODS[current - 1]].toLowerCase()} is done.` });
      }
    }
  }

  const allDone = total > 0 && open.length === 0;
  const tiles = DAY_PERIODS.map((tilePeriod, index): PlanTile => {
    const inTile = tasks.filter((task) => inPeriod(task, index));
    const left = inTile.filter((task) => task.status !== "COMPLETED");
    const active = index === current && !allDone;
    let sub: string;
    if (active) sub = "Now";
    else if (inTile.length === 0) sub = "Free";
    else if (left.length === 0) sub = "Done";
    else if (index < current) sub = `${left.length} left`;
    else sub = `from ${formatDueTime(left.sort(byTime)[0].dueTime!)}`;
    return {
      period: tilePeriod,
      label: PERIOD_LABELS[tilePeriod],
      count: inTile.length,
      sub,
      active,
      done: inTile.length > 0 && left.length === 0,
    };
  });

  return {
    period,
    periodLabel: PERIOD_LABELS[period],
    title: `Good ${period}, ${firstName}!`,
    segments,
    next,
    total,
    done,
    anytime: tasks.filter((task) => !task.dueTime).length,
    tiles,
  };
}
