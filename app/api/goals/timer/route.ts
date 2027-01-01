import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { sessionMilliseconds, settleIdleSession } from "@/lib/goal-progress";

/**
 * Pauses, resumes or records activity on the open work session of one goal, or
 * of one time box (`box:<id>`) or board task (`task:<id>`), without needing the session id. Called by TimerAutoPause: `pause` arrives as
 * a sendBeacon when the last HumanKa tab closes, `resume` when a reload or a
 * still-open tab shows the page did not really go away, and `activity` while
 * the user is active. Each is a no-op if the timer is already in that state or
 * the session has changed. `status` changes nothing and is not activity. Every
 * answer says whether the session is still open, and whether reserved idle time
 * now waits for the user to verify it.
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
  const target = /^(box:|task:)?([0-9a-f-]{36})$/i.exec(form.get("target") ?? "");
  if (!operation || !["pause", "resume", "activity", "status"].includes(operation) || !target) {
    return new Response(null, { status: 400 });
  }
  const userId = session.user.id;
  const owner = target[1] === "box:" ? { timeBoxId: target[2] } : target[1] ? { taskId: target[2] } : { goalId: target[2] };
  const result = await prisma.$transaction(async (tx) => {
    // Same per-user lock as mutateGoal, so this never races a button click.
    await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    const open = await tx.goalWorkSession.findFirst({ where: { userId, ...owner, endedAt: null } });
    if (!open) return { open: false, needsVerify: false };
    if (operation === "status") return { open: true, needsVerify: open.pendingMs > 0 };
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
    return { open: true, needsVerify: open.pendingMs > 0 };
  });
  return Response.json(result);
}
