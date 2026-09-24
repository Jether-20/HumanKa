ALTER TABLE "task" ADD COLUMN "startDate" DATE;

-- Schedules support any minute (for example 10:50), while the original board
-- picker used half-hour slots. Linked tasks must preserve the schedule time.
ALTER TABLE "task" DROP CONSTRAINT "task_due_time_format";
ALTER TABLE "task" ADD CONSTRAINT "task_due_time_format"
    CHECK ("dueTime" IS NULL OR "dueTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- Existing dated tasks belong to their due day. Undated tasks belong to the
-- Philippine calendar day they were created; no task or event is discarded.
UPDATE "task"
SET "startDate" = COALESCE("dueDate", ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Manila')::date);
UPDATE "task" SET "dueDate" = "startDate" WHERE "dueDate" IS NULL;
ALTER TABLE "task" ALTER COLUMN "startDate" SET NOT NULL;
CREATE INDEX "task_userId_startDate_dueDate_idx" ON "task"("userId", "startDate", "dueDate");

ALTER TABLE "schedule" ADD COLUMN "taskId" UUID;
UPDATE "schedule" SET "taskId" = gen_random_uuid();

-- Existing schedules start and end on their original date. A single linked
-- task supplies their status and history in both Schedule and Kanban.
INSERT INTO "task" (
    "id", "userId", "title", "notes", "status", "priority", "position",
    "startDate", "dueDate", "dueTime", "createdAt", "updatedAt"
)
SELECT "taskId", "userId", "title", "notes", 'TODO', "priority", 0,
       "date", "date", "time", "createdAt", "updatedAt"
FROM "schedule";

INSERT INTO "task_event" ("id", "taskId", "userId", "type", "payload", "createdAt")
SELECT gen_random_uuid(), "taskId", "userId", 'CREATED',
       jsonb_build_object('title', "title", 'status', 'TODO', 'priority', "priority"), "createdAt"
FROM "schedule";

ALTER TABLE "schedule" ALTER COLUMN "taskId" SET NOT NULL;
CREATE UNIQUE INDEX "schedule_taskId_key" ON "schedule"("taskId");
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_taskId_fkey"
    FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
