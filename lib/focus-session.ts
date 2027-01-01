import { prisma } from "@/db/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { settleIdleSession, stoppedSession } from "@/lib/goal-progress";

/** Every focus session of a task, whether timed directly or through its time box. */
export function taskSessionsWhere(userId: string, taskId: string) {
  return { userId, OR: [{ taskId }, { timeBox: { taskId } }] } satisfies Prisma.GoalWorkSessionWhereInput;
}

/**
 * Ends the open focus session of a task, such as when it leaves In Progress by
 * any route: the board, Schedule, or the plan. Returns false if none was open.
 */
export async function stopTaskTimer(tx: Prisma.TransactionClient, userId: string, taskId: string, now: Date): Promise<boolean> {
  const open = await tx.goalWorkSession.findFirst({ where: { ...taskSessionsWhere(userId, taskId), endedAt: null } });
  if (!open) return false;
  await tx.goalWorkSession.updateMany({ where: { id: open.id, endedAt: null }, data: stoppedSession(open, now) });
  return true;
}

/**
 * Starts or continues focus on a time box or a board task, and moves its task
 * to In Progress. The caller holds the per-user lock and has checked that the
 * task may be timed.
 */
export async function startFocusSession(
  tx: Prisma.TransactionClient,
  userId: string,
  owner: { timeBoxId: string } | { taskId: string },
  task: { id: string; status: string },
  now: Date,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const open = await tx.goalWorkSession.findFirst({ where: { userId, endedAt: null } });
  const own = !!open && ("timeBoxId" in owner ? open.timeBoxId === owner.timeBoxId : open.taskId === owner.taskId);
  if (open?.runningSince) {
    const settled = settleIdleSession(open, now.getTime(), true);
    // Three idle hours already paused it; otherwise it really is running.
    if (!settled || settled.runningSince) {
      return own ? { ok: true } : { ok: false, error: "Another focus timer is running. Pause or stop it first." };
    }
    await tx.goalWorkSession.update({ where: { id: open.id }, data: settled });
  }
  if (open?.goalId) return { ok: false, error: "A goal session is paused. Stop it on the Goals page first." };
  if (own) {
    await tx.goalWorkSession.update({ where: { id: open.id }, data: { runningSince: now, lastActivityAt: now } });
  } else {
    // A session paused by closing its tab gives up the slot; its time is saved.
    if (open) await tx.goalWorkSession.update({ where: { id: open.id }, data: { endedAt: now } });
    await tx.goalWorkSession.create({ data: { ...owner, userId, startedAt: now, runningSince: now, lastActivityAt: now } });
  }
  if (task.status === "TODO") {
    await tx.task.update({ where: { id: task.id, userId }, data: { status: "IN_PROGRESS" } });
    await tx.taskEvent.create({
      data: { taskId: task.id, userId, type: "MOVED", payload: { from: "TODO", to: "IN_PROGRESS" }, createdAt: now },
    });
  }
  return { ok: true };
}

type OpenSession = Parameters<typeof settleIdleSession>[0] & { id: string; runningSince: Date | null; lastActivityAt: Date | null };

/**
 * A timer left three hours without activity pauses on page load, even if no
 * tab was open to notice. Matching the read values skips the write if a click
 * or an activity ping changed the session meanwhile.
 */
export async function pauseIdleSession(open: OpenSession | undefined, now: Date): Promise<void> {
  const settled = open && settleIdleSession(open, now.getTime(), false);
  if (!open?.runningSince || !settled) return;
  const { count } = await prisma.goalWorkSession.updateMany({
    where: { id: open.id, runningSince: open.runningSince, lastActivityAt: open.lastActivityAt }, data: settled,
  });
  if (count) Object.assign(open, settled);
}
