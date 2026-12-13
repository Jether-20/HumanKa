import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { sessionMilliseconds } from "@/lib/goal-progress";

/**
 * Pauses or resumes the open work session of one goal without needing the
 * session id. Called by TimerAutoPause: `pause` arrives as a sendBeacon when
 * the last HumanKa tab closes, `resume` when a reload or a still-open tab
 * shows the page did not really go away. Both are no-ops if the timer is
 * already in that state or the session has changed.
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
  if ((operation !== "pause" && operation !== "resume") || !goalId || !/^[0-9a-f-]{36}$/i.test(goalId)) {
    return new Response(null, { status: 400 });
  }
  const userId = session.user.id;
  await prisma.$transaction(async (tx) => {
    // Same per-user lock as mutateGoal, so this never races a button click.
    await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    const open = await tx.goalWorkSession.findFirst({ where: { userId, goalId, endedAt: null } });
    if (!open) return;
    const now = new Date();
    if (operation === "pause" && open.runningSince) {
      await tx.goalWorkSession.update({ where: { id: open.id }, data: { elapsedMs: sessionMilliseconds(open, now.getTime()), runningSince: null } });
    }
    if (operation === "resume" && !open.runningSince) {
      await tx.goalWorkSession.update({ where: { id: open.id }, data: { runningSince: now } });
    }
  });
  return new Response(null, { status: 204 });
}
