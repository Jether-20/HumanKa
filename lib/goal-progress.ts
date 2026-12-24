import { calendarDayKey } from "@/lib/calendar";

export type MilestoneProgress = {
  completedAt: unknown;
  tasks: { completedAt: unknown }[];
};

export function goalProgress(milestones: MilestoneProgress[], completedAt: unknown = null) {
  const tasks = milestones.flatMap((milestone) => milestone.tasks);
  const completed = tasks.filter((task) => task.completedAt).length;
  return {
    total: tasks.length,
    completed,
    remaining: tasks.length - completed,
    percent: completedAt ? 100 : tasks.length ? Math.floor(completed / tasks.length * 100) : 0,
    canComplete: milestones.length > 0 && milestones.every((milestone) =>
      Boolean(milestone.completedAt) && milestone.tasks.length > 0 && milestone.tasks.every((task) => task.completedAt)),
  };
}

/** After this long without activity in HumanKa, running time is reserved instead of counted. */
export const IDLE_RESERVE_MS = 3_600_000;
/** After this long without activity, the timer pauses, so at most two hours are ever reserved. */
export const IDLE_PAUSE_MS = 3 * 3_600_000;

type CountedSession = { elapsedMs: number; runningSince: Date | string | null; lastActivityAt?: Date | string | null };

/** The last activity of the current run. Sessions from before activity tracking fall back to the run's start. */
function activityBase(since: number, lastActivityAt: Date | string | null | undefined) {
  return Math.max(since, lastActivityAt ? new Date(lastActivityAt).getTime() : since);
}

/** Counted time. A run stops counting an hour after its last activity: what follows is reserved. */
export function sessionMilliseconds(session: CountedSession, now: number) {
  if (!session.runningSince) return session.elapsedMs;
  const since = new Date(session.runningSince).getTime();
  return session.elapsedMs + Math.max(0, Math.min(now, activityBase(since, session.lastActivityAt) + IDLE_RESERVE_MS) - since);
}

/** Reserved time awaiting verification: what is saved plus what the current run is building up. */
export function reservedMilliseconds(session: CountedSession & { pendingMs: number }, now: number) {
  if (!session.runningSince) return session.pendingMs;
  const base = activityBase(new Date(session.runningSince).getTime(), session.lastActivityAt);
  return session.pendingMs + Math.max(0, Math.min(now, base + IDLE_PAUSE_MS) - (base + IDLE_RESERVE_MS));
}

/**
 * Moves a running session's reserved time into `pendingMs`, returning the
 * update to save, or null when nothing changes. Three hours without activity
 * pause it at the three-hour mark. `returning` means the user is here now (an
 * activity ping or a click): reserved time up to now is saved and the timer
 * keeps running from now. Page loads pass false: a refresh is not activity.
 */
export function settleIdleSession(session: CountedSession & { pendingMs: number }, now: number, returning: boolean) {
  if (!session.runningSince) return null;
  const since = new Date(session.runningSince).getTime();
  const base = activityBase(since, session.lastActivityAt);
  const idle = now - base;
  if (idle < IDLE_RESERVE_MS || (!returning && idle < IDLE_PAUSE_MS)) return null;
  const counted = { elapsedMs: session.elapsedMs + base + IDLE_RESERVE_MS - since };
  if (idle >= IDLE_PAUSE_MS) return { ...counted, pendingMs: session.pendingMs + IDLE_PAUSE_MS - IDLE_RESERVE_MS, runningSince: null };
  return { ...counted, pendingMs: session.pendingMs + idle - IDLE_RESERVE_MS, runningSince: new Date(now), lastActivityAt: new Date(now) };
}

/** Ends a session now: reserved idle time is kept for verification, the rest is counted. */
export function stoppedSession(session: CountedSession & { pendingMs: number }, now: Date) {
  const settled = { ...session, ...settleIdleSession(session, now.getTime(), true) };
  return { elapsedMs: sessionMilliseconds(settled, now.getTime()), pendingMs: settled.pendingMs, runningSince: null, endedAt: now };
}

type Verification = { mode: "all" | "none" } | { mode: "custom"; hours: number; minutes: number };

/** The update for the user's verdict on reserved time. A running session keeps running from now. */
export function verifiedSession(session: CountedSession & { pendingMs: number }, verify: Verification, now: Date) {
  const counted = sessionMilliseconds(session, now.getTime());
  const total = verify.mode === "custom" ? Math.min(counted + session.pendingMs, (verify.hours * 60 + verify.minutes) * 60_000)
    : verify.mode === "all" ? counted + session.pendingMs : counted;
  return { elapsedMs: total, pendingMs: 0, ...(session.runningSince ? { runningSince: now, lastActivityAt: now } : {}) };
}

export type GoalSort = "newest" | "target" | "progress";

type ListedGoal = { title: string; createdAt: Date; targetDate: Date | null; completedAt: Date | null; milestones: MilestoneProgress[] };

/**
 * The goal list's search and sort. Title search ignores case; ties fall back to
 * newest first. Goals without a target date sort after those with one.
 */
export function filterGoals<G extends ListedGoal>(goals: G[], { query, sort }: { query: string; sort: GoalSort }): G[] {
  const needle = query.trim().toLowerCase();
  const listed = needle ? goals.filter((goal) => goal.title.toLowerCase().includes(needle)) : [...goals];
  const newest = (a: G, b: G) => b.createdAt.getTime() - a.createdAt.getTime();
  const percent = (goal: G) => goalProgress(goal.milestones, goal.completedAt).percent;
  return listed.sort((a, b) => {
    if (sort === "target") {
      if (a.targetDate && b.targetDate) return a.targetDate.getTime() - b.targetDate.getTime() || newest(a, b);
      if (a.targetDate || b.targetDate) return a.targetDate ? -1 : 1;
    }
    if (sort === "progress") return percent(b) - percent(a) || newest(a, b);
    return newest(a, b);
  });
}

const TIMER_OPERATIONS = ["start", "pause", "resume", "stop"] as const;
export type TimerOperation = (typeof TIMER_OPERATIONS)[number];

export function isTimerOperation(operation: string): operation is TimerOperation {
  return (TIMER_OPERATIONS as readonly string[]).includes(operation);
}

type TimerSession = { id: string; goalId: string | null; userId: string; startedAt: Date; runningSince: Date | null; lastActivityAt: Date | null; elapsedMs: number; pendingMs: number; endedAt: Date | null };
type TimerGoal = { id: string; userId: string; startedAt: Date | null; workSessions: TimerSession[] };

/**
 * Optimistic projection of a timer action, shown while the server action saves.
 * Server timestamps stay authoritative: the revalidated page replaces this view.
 * A transition that no longer applies (for example, after another tab's refresh)
 * returns the input unchanged, so React can safely re-apply it to new props.
 */
export function applyGoalTimer<G extends TimerGoal>(goals: G[], action: { operation: TimerOperation; goalId: string; now: Date }): G[] {
  const { operation, goalId, now } = action;
  const open = goals.flatMap((goal) => goal.workSessions).find((session) => !session.endedAt);
  if (operation === "start") {
    if (open) return goals;
    return goals.map((goal) => goal.id !== goalId ? goal : {
      ...goal,
      startedAt: goal.startedAt ?? now,
      workSessions: [{ id: `optimistic-${goalId}`, goalId, userId: goal.userId, startedAt: now, runningSince: now, lastActivityAt: now, elapsedMs: 0, pendingMs: 0, endedAt: null }, ...goal.workSessions],
    });
  }
  if (!open || open.goalId !== goalId) return goals;
  if (operation === "pause" && !open.runningSince) return goals;
  if (operation === "resume" && open.runningSince) return goals;
  const changes = operation === "resume"
    ? { runningSince: now, lastActivityAt: now }
    : { elapsedMs: sessionMilliseconds(open, now.getTime()), runningSince: null, ...(operation === "stop" ? { endedAt: now } : {}) };
  return goals.map((goal) => goal.id !== goalId ? goal : {
    ...goal,
    workSessions: goal.workSessions.map((session) => session.id === open.id ? { ...session, ...changes } : session),
  });
}

export function goalCalendarDays(startDate: string, endDate: string) {
  return Math.max(0, Math.round((Date.parse(endDate.slice(0, 10)) - Date.parse(startDate.slice(0, 10))) / 86_400_000));
}

export function timerLabel(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 3600).toString().padStart(2, "0")}:${Math.floor(seconds / 60 % 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

export function focusTime(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** The Asia/Manila calendar year of a moment, matching the rest of the goals page. */
export function focusYear(date: Date | string) {
  return Number(calendarDayKey(new Date(date)).slice(0, 4));
}

/**
 * Focused time per Manila year. A session counts toward the year it started in:
 * sessions keep one elapsed total, so one crossing New Year's midnight cannot be split.
 */
export function focusByYear(sessions: { startedAt: Date | string; elapsedMs: number; runningSince: Date | string | null }[], now: number) {
  const years = new Map<number, number>();
  for (const session of sessions) {
    const year = focusYear(session.startedAt);
    years.set(year, (years.get(year) ?? 0) + sessionMilliseconds(session, now));
  }
  return years;
}

/**
 * Where the current year's focus stands against its goal. Today counts as an
 * elapsed day for the expected share and as a remaining day for the daily need.
 * Returns null for any other year: pace only means something while the year runs.
 */
export function yearPace({ year, goalHours, focusedMs, now }: { year: number; goalHours: number; focusedMs: number; now: number }) {
  const today = calendarDayKey(new Date(now));
  if (Number(today.slice(0, 4)) !== year || goalHours <= 0) return null;
  const daysInYear = goalCalendarDays(`${year}-01-01`, `${year + 1}-01-01`);
  const dayOfYear = goalCalendarDays(`${year}-01-01`, today) + 1;
  const focusedHours = focusedMs / 3_600_000;
  const expectedHours = goalHours * dayOfYear / daysInYear;
  return {
    expectedPercent: expectedHours / goalHours * 100,
    perDayHours: Math.max(0, goalHours - focusedHours) / (daysInYear - dayOfYear + 1),
    aheadHours: focusedHours - expectedHours,
  };
}

/** The Monday that starts the Asia/Manila calendar week containing `now`, as a day key. */
export function weekStartKey(now: number) {
  const today = calendarDayKey(new Date(now));
  const midnight = Date.parse(`${today}T00:00:00Z`);
  const sinceMonday = (new Date(midnight).getUTCDay() + 6) % 7;
  return new Date(midnight - sinceMonday * 86_400_000).toISOString().slice(0, 10);
}

export type GoalStatus = "onTrack" | "behind" | "idle";
export const IDLE_AFTER_DAYS = 7;

type StatusGoal = {
  createdAt: Date; startDate: Date; targetDate: Date | null; completedAt: Date | null;
  milestones: MilestoneProgress[];
  workSessions: { startedAt: Date; endedAt: Date | null; runningSince: Date | null }[];
};

/**
 * How an active goal is going, derived from data the goal already has.
 * Idle comes first: no task checked and no focus session in the last 7 days
 * (an open session counts as activity). Otherwise behind when, against a
 * target date, the share of tasks done trails the share of the start-to-target
 * span already elapsed. Everything else, including goals without a target, is on track.
 */
export function goalStatus(goal: StatusGoal, now: number): GoalStatus {
  const times = [goal.createdAt.getTime()];
  for (const session of goal.workSessions) {
    if (!session.endedAt) return statusAgainstTarget(goal, now);
    times.push(session.endedAt.getTime());
  }
  for (const milestone of goal.milestones) for (const task of milestone.tasks) {
    if (task.completedAt instanceof Date) times.push(task.completedAt.getTime());
  }
  if (now - Math.max(...times) > IDLE_AFTER_DAYS * 86_400_000) return "idle";
  return statusAgainstTarget(goal, now);
}

function statusAgainstTarget(goal: StatusGoal, now: number): GoalStatus {
  if (!goal.targetDate) return "onTrack";
  const start = goal.startDate.toISOString(), target = goal.targetDate.toISOString();
  const span = goalCalendarDays(start, target);
  const elapsed = goalCalendarDays(start, calendarDayKey(new Date(now)));
  const expected = span ? Math.min(100, elapsed / span * 100) : 100;
  return goalProgress(goal.milestones, goal.completedAt).percent < expected ? "behind" : "onTrack";
}
