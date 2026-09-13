ALTER TABLE "task" ADD COLUMN "completedAt" TIMESTAMP(3);

-- Preserve the actual completion time for existing tasks. Legacy rows without
-- a completion event fall back to their last update rather than expiring anew.
UPDATE "task" AS t
SET "completedAt" = COALESCE(
    (SELECT MAX(e."createdAt")
     FROM "task_event" AS e
     WHERE e."taskId" = t."id"
       AND e."type" = 'MOVED'
       AND e."payload"->>'to' = 'COMPLETED'),
    t."updatedAt"
)
WHERE t."status" = 'COMPLETED';
