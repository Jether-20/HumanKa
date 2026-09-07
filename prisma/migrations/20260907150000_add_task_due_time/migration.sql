ALTER TABLE "task"
ADD COLUMN "dueTime" VARCHAR(5);

ALTER TABLE "task"
ADD CONSTRAINT "task_due_time_format"
CHECK ("dueTime" IS NULL OR "dueTime" ~ '^([01][0-9]|2[0-3]):(00|30)$');

ALTER TYPE "TaskEventType" ADD VALUE 'DUE_TIME_CHANGED';
