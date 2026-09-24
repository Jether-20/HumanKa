import { prisma } from "@/db/prisma";
import { Prisma } from "@/generated/prisma/client";
import { calendarDayKey } from "@/lib/calendar";

/**
 * One atomic statement locks overdue rows, changes their status, and appends
 * history. Concurrent page loads/cron calls cannot produce duplicate events.
 * Record the actual deadline midnight, even if the first visit is days later.
 */
export async function expireTasks(now = new Date(), userId?: string): Promise<number> {
  const today = new Date(`${calendarDayKey(now)}T00:00:00.000Z`);
  return prisma.$executeRaw`
    WITH overdue AS (
      SELECT "id", "status"
      FROM "task"
      WHERE "status" IN ('TODO', 'IN_PROGRESS')
        AND "archivedAt" IS NULL
        AND COALESCE("dueDate", "startDate") < ${today}::date
        ${userId ? Prisma.sql`AND "userId" = ${userId}::uuid` : Prisma.empty}
      ORDER BY "id"
      FOR UPDATE
    ), changed AS (
      UPDATE "task" t
      SET "status" = 'MISSED', "updatedAt" = ${now}
      FROM overdue o
      WHERE t."id" = o."id"
      RETURNING t."id", t."userId", o."status" AS "previousStatus",
                COALESCE(t."dueDate", t."startDate") AS "endDate"
    )
    INSERT INTO "task_event" ("id", "taskId", "userId", "type", "payload", "createdAt")
    SELECT gen_random_uuid(), "id", "userId", 'MOVED',
           jsonb_build_object('from', "previousStatus", 'to', 'MISSED'),
           ("endDate" + INTERVAL '1 day' - INTERVAL '8 hours')
    FROM changed
  `;
}
