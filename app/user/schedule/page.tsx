import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { calendarDayKey } from "@/lib/calendar";
import { scheduleDateSchema } from "@/lib/schedule-validation";
import { weekDays, weekStart } from "@/lib/schedule-calendar";
import { ScheduleWeek, type ScheduleCalendarItem } from "./schedule-week";

export const metadata: Metadata = { title: "Schedule" };

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");

  const requested = (await searchParams).date;
  const parsedDate = scheduleDateSchema.safeParse(Array.isArray(requested) ? requested[0] : requested);
  const selectedDate = parsedDate.success ? parsedDate.data : calendarDayKey(new Date());
  const start = weekStart(selectedDate);
  const days = weekDays(start);
  const startDate = new Date(`${days[0]}T00:00:00.000Z`);
  const endDate = new Date(`${days[6]}T00:00:00.000Z`);
  endDate.setUTCDate(endDate.getUTCDate() + 1);

  const rows = await prisma.schedule.findMany({
    where: { userId: session.user.id, date: { gte: startDate, lt: endDate } },
    orderBy: [{ date: "asc" }, { time: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true, title: true, notes: true, time: true, priority: true, date: true },
  });
  const schedules: ScheduleCalendarItem[] = rows.map((schedule) => ({
    ...schedule,
    date: schedule.date.toISOString().slice(0, 10),
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
        <p className="text-muted-foreground mt-2 text-sm">Plan your week, one day and time at a time.</p>
      </header>
      <ScheduleWeek start={start} selectedDate={selectedDate} schedules={schedules} />
    </div>
  );
}
