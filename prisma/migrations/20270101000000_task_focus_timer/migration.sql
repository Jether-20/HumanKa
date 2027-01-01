-- A focus session now belongs to a goal, a time box, or a board task. The
-- existing partial unique index still allows one open session per user.
ALTER TABLE "goal_work_session" ADD COLUMN "taskId" UUID;
ALTER TABLE "goal_work_session" DROP CONSTRAINT "goal_session_one_owner_check";
ALTER TABLE "goal_work_session" ADD CONSTRAINT "goal_session_one_owner_check"
    CHECK (num_nonnulls("goalId", "timeBoxId", "taskId") = 1);
CREATE INDEX "goal_work_session_taskId_idx" ON "goal_work_session"("taskId");
ALTER TABLE "goal_work_session" ADD CONSTRAINT "goal_work_session_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Total focused time at which a task's countdown reaches zero. Null counts up.
ALTER TABLE "task" ADD COLUMN "timerTargetMs" DOUBLE PRECISION;
