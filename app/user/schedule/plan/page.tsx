import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BoardDayRefresh } from "@/components/board/board-day-refresh";
import { prisma } from "@/db/prisma";
import { boardDayStart } from "@/lib/board-day";
import { calendarDayKey } from "@/lib/calendar";
import { dayBoxesWhere, openSchedulesWhere, waitingItemsWhere } from "@/lib/day-plan";
import { pauseIdleSession } from "@/lib/focus-session";
import { minutes } from "@/lib/routine";
import { getSession } from "@/lib/session";
import { expireTasks } from "@/lib/task-expiry";
import { underestimate } from "@/lib/time-box-insights";
import { ScheduleTabs } from "../schedule-tabs";
import { PlanDay } from "./plan-day";

export const metadata: Metadata = { title: "Today's Plan" };

export default async function PlanPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");

  const userId = session.user.id;
  const now = new Date();
  const todayKey = calendarDayKey(now);
  const today = new Date(`${todayKey}T00:00:00.000Z`);
  // Unfinished boxes return to the waiting list once their task is Missed.
  await expireTasks(now, userId);

  const [owner, items, boxes, routine, schedules, sessions, timed] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { dailyTaskLimit: true } }),
    prisma.planItem.findMany({
      where: waitingItemsWhere(userId),
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, title: true, dueSoon: true, matters: true, waitUntil: true, createdAt: true, boxes: { select: { date: true } } },
    }),
    prisma.timeBox.findMany({
      where: dayBoxesWhere(userId, today),
      select: { id: true, plannedStart: true, plannedEnd: true, task: { select: { id: true, title: true, status: true, schedule: { select: { time: true, endTime: true } } } } },
    }),
    prisma.routineItem.findMany({ where: { userId }, select: { id: true, title: true, startTime: true, endTime: true, days: true } }),
    prisma.schedule.findMany({ where: openSchedulesWhere(userId, today), select: { time: true, endTime: true } }),
    // Today's sessions, plus any earlier one still open or awaiting verification.
    prisma.goalWorkSession.findMany({
      where: { userId, timeBoxId: { not: null }, OR: [{ endedAt: null }, { pendingMs: { gt: 0 } }, { timeBox: { date: today } }] },
      orderBy: { startedAt: "asc" },
      include: { timeBox: { select: { task: { select: { title: true } } } } },
    }),
    // Recent finished boxes with a verified timer, to learn how long guesses run.
    prisma.timeBox.findMany({
      where: { userId, task: { status: "COMPLETED" }, workSessions: { some: {}, none: { pendingMs: { gt: 0 } } } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        itemId: true, date: true, plannedStart: true, plannedEnd: true, estimateMinutes: true, createdAt: true,
        task: { select: { status: true, completedAt: true } },
        workSessions: { select: { elapsedMs: true, pendingMs: true } },
      },
    }),
  ]);
  await pauseIdleSession(sessions.find((focus) => !focus.endedAt), now);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <BoardDayRefresh renderedDay={boardDayStart(now).getTime()} />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
          <p className="text-muted-foreground mt-2 text-sm">Empty your head, pick what matters, and give it a time.</p>
        </div>
        <ScheduleTabs />
      </header>
      <PlanDay
        serverNow={now.getTime()}
        limit={owner.dailyTaskLimit}
        items={items.map(({ boxes: past, waitUntil, ...item }) => ({
          ...item,
          timesPlanned: new Set(past.map((box) => box.date.getTime())).size,
          later: waitUntil !== null && waitUntil > today,
        }))}
        boxes={boxes.map(({ id, plannedStart, plannedEnd, task }) => ({
          id,
          taskId: task.id,
          title: task.title,
          status: task.status,
          plannedMinutes: minutes(plannedEnd) - minutes(plannedStart),
          time: task.schedule?.time ?? plannedStart,
          endTime: task.schedule?.endTime ?? plannedEnd,
        })).sort((a, b) => a.time.localeCompare(b.time))}
        sessions={sessions.map(({ timeBox, timeBoxId, id, elapsedMs, pendingMs, runningSince, lastActivityAt, endedAt }) => ({
          id, boxId: timeBoxId!, title: timeBox!.task.title, elapsedMs, pendingMs, runningSince, lastActivityAt, open: !endedAt,
        }))}
        habit={underestimate(timed)}
        routine={routine}
        schedules={schedules}
      />
    </div>
  );
}
