import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { sessionMilliseconds, settleIdleSession } from "@/lib/goal-progress";

/**
 * Pauses, resumes or records activity on the open work session of one goal
 * without needing the session id. Called by TimerAutoPause: `pause` arrives as
 * a sendBeacon when the last HumanKa tab closes, `resume` when a reload or a
 * still-open tab shows the page did not really go away, and `activity` while
 * the user is active. Each is a no-op if the timer is already in that state or
 * the session has changed. `activity` answers whether reserved idle time now
 * waits for the user to verify it.
 */
export async function POST(request: Request) {
  // Beacons are same-origin; refuse cross-site posts carrying the cookie.
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user.emailVerified || session.user.role === "admin") {
    return new Response(null, { status: 401 });
  }
  const form = new URLSearchParams(await request.text());
  const operation = form.get("operation");
  const goalId = form.get("goalId");
  if ((operation !== "pause" && operation !== "resume" && operation !== "activity") || !goalId || !/^[0-9a-f-]{36}$/i.test(goalId)) {
    return new Response(null, { status: 400 });
  }
  const userId = session.user.id;
  const needsVerify = await prisma.$transaction(async (tx) => {
    // Same per-user lock as mutateGoal, so this never races a button click.
    await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    const open = await tx.goalWorkSession.findFirst({ where: { userId, goalId, endedAt: null } });
    if (!open) return false;
    const now = new Date();
    // Every call here follows the user being present: reserve idle time up to now.
    const settled = settleIdleSession(open, now.getTime(), true);
    if (settled) {
      await tx.goalWorkSession.update({ where: { id: open.id }, data: settled });
      Object.assign(open, settled);
    }
    if (operation === "pause" && open.runningSince) {
      await tx.goalWorkSession.update({ where: { id: open.id }, data: { elapsedMs: sessionMilliseconds(open, now.getTime()), runningSince: null } });
    }
    if (operation === "resume" && !open.runningSince) {
      await tx.goalWorkSession.update({ where: { id: open.id }, data: { runningSince: now, lastActivityAt: now } });
    }
    if (operation === "activity" && open.runningSince && !settled) {
      await tx.goalWorkSession.update({ where: { id: open.id }, data: { lastActivityAt: now } });
    }
    return open.pendingMs > 0;
  });
  return Response.json({ needsVerify });
}
