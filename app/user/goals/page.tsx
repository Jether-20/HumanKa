import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/db/prisma";
import { pauseIdleSession } from "@/lib/focus-session";
import { getSession } from "@/lib/session";
import { GoalsWorkspace } from "./goals-workspace";

export const metadata: Metadata = { title: "Goals" };

export default async function GoalsPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");
  // Run concurrently: each Neon query costs a round trip.
  const [goals, focusGoals, boxSessions] = await Promise.all([
    prisma.goal.findMany({
      where: { userId: session.user.id },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: {
        milestones: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], include: {
          tasks: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
        } },
        workSessions: { orderBy: [{ startedAt: "desc" }, { id: "asc" }] },
      },
    }),
    prisma.focusYearGoal.findMany({ where: { userId: session.user.id }, select: { year: true, hours: true } }),
    // Time box and board task focus counts toward the yearly total, not toward any goal.
    prisma.goalWorkSession.findMany({
      where: { userId: session.user.id, goalId: null },
      include: { task: { select: { title: true } }, timeBox: { select: { task: { select: { title: true } } } } },
    }),
  ]);
  const now = new Date();
  const sessions = [...goals.flatMap((goal) => goal.workSessions), ...boxSessions];
  await pauseIdleSession(sessions.find((workSession) => !workSession.endedAt), now);
  return <GoalsWorkspace goals={goals} focusGoals={focusGoals} boxSessions={boxSessions} serverNow={now.getTime()} />;
}
