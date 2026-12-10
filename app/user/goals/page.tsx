import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/db/prisma";
import { getSession } from "@/lib/session";
import { GoalsWorkspace } from "./goals-workspace";

export const metadata: Metadata = { title: "Goals" };

export default async function GoalsPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");
  // Run concurrently: each Neon query costs a round trip.
  const [goals, focusGoals] = await Promise.all([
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
  ]);
  const now = new Date();
  return <GoalsWorkspace goals={goals} focusGoals={focusGoals} serverNow={now.getTime()} />;
}
