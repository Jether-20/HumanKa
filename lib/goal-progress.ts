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

export function goalCalendarDays(startDate: string, endDate: string) {
  return Math.max(0, Math.round((Date.parse(endDate.slice(0, 10)) - Date.parse(startDate.slice(0, 10))) / 86_400_000));
}

export function focusTime(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
