import type { Prisma } from "@/generated/prisma/client";

const ACTIVE = ["TODO", "IN_PROGRESS"] as const;

/**
 * Items with no active or completed box. An unfinished box from an earlier day is
 * still active: it waits on the board until the user continues or archives it.
 */
export function waitingItemsWhere(userId: string): Prisma.PlanItemWhereInput {
  return {
    userId,
    archivedAt: null,
    boxes: { none: { task: { OR: [
      { status: "COMPLETED" },
      { status: { in: [...ACTIVE] }, archivedAt: null },
    ] } } },
  };
}

/** Schedules still holding time on a day, including multi-day ranges. */
export function openSchedulesWhere(userId: string, today: Date): Prisma.ScheduleWhereInput {
  return {
    userId,
    date: { lte: today },
    task: { archivedAt: null, status: { in: [...ACTIVE] }, dueDate: { gte: today } },
  };
}

/** The day's boxes that count toward the limit; moved and deleted ones do not. */
export function dayBoxesWhere(userId: string, today: Date): Prisma.TimeBoxWhereInput {
  return { userId, date: today, task: { archivedAt: null } };
}
