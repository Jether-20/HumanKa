import { prisma } from "@/db/prisma";
import { TaskStatus } from "@/generated/prisma/enums";
import type { TaskModel } from "@/generated/prisma/models";
import { boardDayStart } from "@/lib/board-day";
import { calendarMonthRange, type CalendarTask } from "@/lib/calendar";

export type BoardTask = TaskModel;
export type Board = Record<TaskStatus, BoardTask[]>;

/** History survives reopening and archiving; query only the requested month. */
export async function getCalendarTasks(userId: string, month: string): Promise<CalendarTask[]> {
  const { start, end } = calendarMonthRange(month);
  const completion = {
    type: "MOVED" as const,
    payload: { path: ["to"], equals: "COMPLETED" },
  };
  const [events, legacyTasks] = await Promise.all([
    prisma.taskEvent.findMany({
      where: { userId, ...completion, createdAt: { gte: start, lt: end }, task: { userId } },
      select: { createdAt: true, task: { select: { id: true, title: true, notes: true } } },
      orderBy: { createdAt: "desc" },
    }),
    // The completedAt migration also preserved legacy tasks without log entries.
    prisma.task.findMany({
      where: {
        userId,
        status: TaskStatus.COMPLETED,
        completedAt: { gte: start, lt: end },
        events: { none: completion },
      },
      select: { id: true, title: true, notes: true, completedAt: true },
    }),
  ]);
  return [
    ...events.map((event) => ({ ...event.task, completedAt: event.createdAt.toISOString() })),
    ...legacyTasks.flatMap((task) => task.completedAt
      ? [{ ...task, completedAt: task.completedAt.toISOString() }]
      : []),
  ];
}

/**
 * Every task still on the board, grouped by column. Archived tasks are filtered
 * out here rather than deleted — they stay in the table, and their events stay
 * in the log.
 */
export async function getBoard(userId: string, now = new Date()): Promise<Board> {
  const tasks = await prisma.task.findMany({
    where: {
      userId,
      archivedAt: null,
      OR: [
        { status: { not: TaskStatus.COMPLETED } },
        { status: TaskStatus.COMPLETED, completedAt: { gte: boardDayStart(now) } },
      ],
    },
    orderBy: [
      { priority: "desc" },
      { position: "asc" },
      { createdAt: "asc" },
    ],
  });

  const board: Board = {
    [TaskStatus.TODO]: [],
    [TaskStatus.IN_PROGRESS]: [],
    [TaskStatus.COMPLETED]: [],
  };

  for (const task of tasks) {
    board[task.status].push(task);
  }

  return board;
}

/**
 * `dueDate` is a Postgres `DATE`, which Prisma hands back as midnight UTC.
 * Formatting it in the server's local zone would show the previous day for
 * anywhere behind UTC, so both helpers below pin the zone to UTC.
 */
export function formatDueDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

/** `YYYY-MM-DD`, the value an `<input type="date">` expects. */
export function dueDateInputValue(date: Date | null): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

/** `18:30` -> `6:30 PM`. */
export function formatDueTime(time: string): string {
  const [hourValue, minute] = time.split(":");
  const hour = Number(hourValue);
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minute} ${hour < 12 ? "AM" : "PM"}`;
}

/** Whole days from today (UTC) to `date`. Negative once the date has passed. */
export function daysUntilDue(date: Date, now = new Date()): number {
  const startOfToday = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  return Math.round((date.getTime() - startOfToday) / 86_400_000);
}
