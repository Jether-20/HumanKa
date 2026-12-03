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

export function sessionMilliseconds(session: { elapsedMs: number; runningSince: Date | string | null }, now: number) {
  return session.elapsedMs + (session.runningSince ? Math.max(0, now - new Date(session.runningSince).getTime()) : 0);
}

const TIMER_OPERATIONS = ["start", "pause", "resume", "stop"] as const;
export type TimerOperation = (typeof TIMER_OPERATIONS)[number];

export function isTimerOperation(operation: string): operation is TimerOperation {
  return (TIMER_OPERATIONS as readonly string[]).includes(operation);
}

type TimerSession = { id: string; goalId: string; userId: string; startedAt: Date; runningSince: Date | null; elapsedMs: number; endedAt: Date | null };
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
      workSessions: [{ id: `optimistic-${goalId}`, goalId, userId: goal.userId, startedAt: now, runningSince: now, elapsedMs: 0, endedAt: null }, ...goal.workSessions],
    });
  }
  if (!open || open.goalId !== goalId) return goals;
  if (operation === "pause" && !open.runningSince) return goals;
  if (operation === "resume" && open.runningSince) return goals;
  const changes = operation === "resume"
    ? { runningSince: now }
    : { elapsedMs: sessionMilliseconds(open, now.getTime()), runningSince: null, ...(operation === "stop" ? { endedAt: now } : {}) };
  return goals.map((goal) => goal.id !== goalId ? goal : {
    ...goal,
    workSessions: goal.workSessions.map((session) => session.id === open.id ? { ...session, ...changes } : session),
  });
}

export function goalCalendarDays(startDate: string, endDate: string) {
  return Math.max(0, Math.round((Date.parse(endDate.slice(0, 10)) - Date.parse(startDate.slice(0, 10))) / 86_400_000));
}

export function focusTime(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
