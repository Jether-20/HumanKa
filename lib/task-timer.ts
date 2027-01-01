import { sessionMilliseconds, timerLabel } from "@/lib/goal-progress";

export const TIMER_PRESET_MINUTES = [15, 25, 45, 60];
export const TIMER_MAX_MINUTES = 720;

/** One focus session of a board task, timed directly or through its time box. */
export type TaskSession = {
  id: string; taskId: string; boxId: string | null; title: string; elapsedMs: number; pendingMs: number;
  runningSince: Date | null; lastActivityAt: Date | null; open: boolean;
};

export function focusedMilliseconds(sessions: Pick<TaskSession, "elapsedMs" | "runningSince" | "lastActivityAt">[], now: number) {
  return sessions.reduce((sum, session) => sum + sessionMilliseconds(session, now), 0);
}

/**
 * What a task's timer shows. `targetMs` is the total focus at which its
 * countdown reaches zero; past that it counts overtime. Null counts up.
 */
export function timerFace(focusedMs: number, targetMs: number | null): { mode: "up" | "down" | "over"; label: string } {
  if (targetMs === null) return { mode: "up", label: timerLabel(focusedMs) };
  const left = targetMs - focusedMs;
  // Round up, so 25 minutes starts at 25:00 and 0 appears only when time is up.
  if (left > 0) return { mode: "down", label: timerLabel(Math.ceil(left / 1000) * 1000) };
  return { mode: "over", label: `+${timerLabel(-left)}` };
}

export type TimerChange = { operation: "run" | "pause"; taskId: string; title: string; now: Date };

/**
 * Optimistic projection of starting or pausing a task's timer, shown while the
 * server saves. A change that no longer applies returns the input unchanged.
 */
export function applyTaskTimer(sessions: TaskSession[], { operation, taskId, title, now }: TimerChange): TaskSession[] {
  const running = sessions.find((session) => session.runningSince);
  if (operation === "pause") {
    if (running?.taskId !== taskId) return sessions;
    return sessions.map((session) => session === running
      ? { ...session, elapsedMs: sessionMilliseconds(session, now.getTime()), runningSince: null, open: false } : session);
  }
  if (running) return sessions;
  const boxId = sessions.find((session) => session.taskId === taskId)?.boxId ?? null;
  return [...sessions, {
    id: `optimistic-${taskId}`, taskId, boxId, title, elapsedMs: 0, pendingMs: 0, runningSince: now, lastActivityAt: now, open: true,
  }];
}
