-- A focus session now belongs to either a goal or a time box. The existing
-- partial unique index still allows one open session per user across both.
ALTER TABLE "goal_work_session" ALTER COLUMN "goalId" DROP NOT NULL;
ALTER TABLE "goal_work_session" ADD COLUMN "timeBoxId" UUID;
ALTER TABLE "goal_work_session" ADD CONSTRAINT "goal_session_one_owner_check"
    CHECK (num_nonnulls("goalId", "timeBoxId") = 1);
CREATE INDEX "goal_work_session_timeBoxId_idx" ON "goal_work_session"("timeBoxId");
ALTER TABLE "goal_work_session" ADD CONSTRAINT "goal_work_session_timeBoxId_fkey" FOREIGN KEY ("timeBoxId") REFERENCES "time_box"("id") ON DELETE CASCADE ON UPDATE CASCADE;
