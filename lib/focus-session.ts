import { prisma } from "@/db/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { settleIdleSession, stoppedSession } from "@/lib/goal-progress";

/**
 * Ends the focus session of a time box when its task leaves In Progress by any
 * route: the board, Schedule, or the plan itself. No-op for other tasks.
 */
export async function stopBoxTimer(tx: Prisma.TransactionClient, userId: string, taskId: string, now: Date): Promise<void> {
  const open = await tx.goalWorkSession.findFirst({ where: { userId, endedAt: null, timeBox: { taskId } } });
  if (open) await tx.goalWorkSession.updateMany({ where: { id: open.id, endedAt: null }, data: stoppedSession(open, now) });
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
