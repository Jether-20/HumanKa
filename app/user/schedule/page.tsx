import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { prisma } from "@/db/prisma";
import { getSession } from "@/lib/session";
import { calendarDayKey } from "@/lib/calendar";
import { scheduleDateSchema } from "@/lib/schedule-validation";
import { weekDays, weekStart } from "@/lib/schedule-calendar";
import { ScheduleWeek, type ScheduleCalendarItem } from "./schedule-week";
import { ScheduleTabs } from "./schedule-tabs";
import { BoardDayRefresh } from "@/components/board/board-day-refresh";
import { boardDayStart } from "@/lib/board-day";
import { expireTasks } from "@/lib/task-expiry";

export const metadata: Metadata = { title: "Schedule" };

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");
  const now = new Date();
  await expireTasks(now, session.user.id);

  const requested = (await searchParams).date;
  const parsedDate = scheduleDateSchema.safeParse(Array.isArray(requested) ? requested[0] : requested);
  const selectedDate = parsedDate.success ? parsedDate.data : calendarDayKey(now);
  const start = weekStart(selectedDate);
  const days = weekDays(start);
  const startDate = new Date(`${days[0]}T00:00:00.000Z`);
  const endDate = new Date(`${days[6]}T00:00:00.000Z`);
  endDate.setUTCDate(endDate.getUTCDate() + 1);

  const rows = await prisma.schedule.findMany({
    where: {
      userId: session.user.id,
      date: { lt: endDate },
      task: { userId: session.user.id, archivedAt: null, dueDate: { gte: startDate } },
    },
    orderBy: [{ date: "asc" }, { time: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true, title: true, notes: true, time: true, endTime: true, priority: true, date: true, taskId: true,
      task: { select: { status: true, dueDate: true, archivedAt: true } },
    },
  });
  const schedules: ScheduleCalendarItem[] = rows.map(({ task, ...schedule }) => ({
    ...schedule,
    date: schedule.date.toISOString().slice(0, 10),
    endDate: (task.dueDate ?? schedule.date).toISOString().slice(0, 10),
    status: task.status,
    archived: task.archivedAt !== null,
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <BoardDayRefresh renderedDay={boardDayStart(now).getTime()} />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
          <p className="text-muted-foreground mt-2 text-sm">Plan your week, one day and time at a time.</p>
        </div>
        <ScheduleTabs />
      </header>
      <ScheduleWeek key={`${start}:${selectedDate}`} start={start} selectedDate={selectedDate} today={calendarDayKey(now)} schedules={schedules} />
    </div>
  );
}
