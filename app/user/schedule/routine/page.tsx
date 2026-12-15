import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { prisma } from "@/db/prisma";
import { getSession } from "@/lib/session";
import { manilaWeekday } from "@/lib/routine";
import { ScheduleTabs } from "../schedule-tabs";
import { RoutineWeek } from "./routine-week";

export const metadata: Metadata = { title: "Daily Routine" };

export default async function RoutinePage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");

  const items = await prisma.routineItem.findMany({
    where: { userId: session.user.id },
    orderBy: [{ startTime: "asc" }, { title: "asc" }],
    select: { id: true, title: true, startTime: true, endTime: true, days: true },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
          <p className="text-muted-foreground mt-2 text-sm">Your daily living routine. It repeats every week.</p>
        </div>
        <ScheduleTabs />
      </header>
      <RoutineWeek items={items} today={manilaWeekday(new Date())} />
    </div>
  );
}
