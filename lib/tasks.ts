import { prisma } from "@/db/prisma";
import { TaskStatus } from "@/generated/prisma/enums";
import type { TaskModel } from "@/generated/prisma/models";
import { boardDayStart } from "@/lib/board-day";
import { calendarDayKey } from "@/lib/calendar";
import { expireTasks } from "@/lib/task-expiry";
import { pauseIdleSession } from "@/lib/focus-session";
import type { TaskSession } from "@/lib/task-timer";

export type BoardTask = TaskModel & { schedule: { id: string; endTime: string | null } | null };
export type Board = Record<Exclude<TaskStatus, "MISSED">, BoardTask[]>;

/**
 * Every task still on the board, grouped by column. Archived tasks are filtered
 * out here rather than deleted — they stay in the table, and their events stay
 * in the log.
 */
export async function getBoard(userId: string, now = new Date()): Promise<Board> {
  await expireTasks(now, userId);
  const today = new Date(`${calendarDayKey(now)}T00:00:00.000Z`);
  const tasks = await prisma.task.findMany({
    where: {
      userId,
      archivedAt: null,
      startDate: { lte: today },
      dueDate: { gte: today },
      OR: [
        { status: { in: [TaskStatus.TODO, TaskStatus.IN_PROGRESS] } },
        { status: TaskStatus.COMPLETED, completedAt: { gte: boardDayStart(now) } },
      ],
    },
    include: { schedule: { select: { id: true, endTime: true } } },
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
    if (task.status !== TaskStatus.MISSED) board[task.status].push(task);
  }

  return board;
}

/**
 * Focus sessions of today's tasks, timed directly or through a time box, plus
 * any other one still open or awaiting verification. Oldest first.
 */
export async function getBoardSessions(userId: string, now = new Date()): Promise<TaskSession[]> {
  const today = new Date(`${calendarDayKey(now)}T00:00:00.000Z`);
  const onBoard = { archivedAt: null, startDate: { lte: today }, dueDate: { gte: today } };
  const task = { select: { id: true, title: true } };
  const sessions = await prisma.goalWorkSession.findMany({
    where: {
      userId,
      goalId: null,
      OR: [{ endedAt: null }, { pendingMs: { gt: 0 } }, { task: onBoard }, { timeBox: { task: onBoard } }],
    },
    orderBy: { startedAt: "asc" },
    include: { task, timeBox: { select: { task } } },
  });
  await pauseIdleSession(sessions.find((session) => !session.endedAt), now);
  return sessions.map(({ id, task, timeBox, timeBoxId, elapsedMs, pendingMs, runningSince, lastActivityAt, endedAt }) => {
    // The check constraint guarantees one of the two once goals are excluded.
    const owner = (task ?? timeBox?.task)!;
    return { id, taskId: owner.id, boxId: timeBoxId, title: owner.title, elapsedMs, pendingMs, runningSince, lastActivityAt, open: !endedAt };
  });
}

/** Open tasks on the board for the Manila day containing `day`, e.g. tomorrow's. */
export async function countOpenTasksForDay(userId: string, day: Date): Promise<number> {
  const date = new Date(`${calendarDayKey(day)}T00:00:00.000Z`);
  return prisma.task.count({
    where: {
      userId,
      archivedAt: null,
      startDate: { lte: date },
      dueDate: { gte: date },
      status: { in: [TaskStatus.TODO, TaskStatus.IN_PROGRESS] },
    },
  });
}

export { formatDueDate, dueDateInputValue, formatDueTime, daysUntilDue } from "@/lib/task-format";
