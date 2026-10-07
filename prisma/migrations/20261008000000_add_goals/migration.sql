CREATE TABLE "goal" (
  "id" UUID NOT NULL PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT NOT NULL,
  "startDate" DATE NOT NULL,
  "targetDate" DATE,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "goal_dates_check" CHECK ("targetDate" IS NULL OR "targetDate" >= "startDate")
);
CREATE INDEX "goal_userId_createdAt_idx" ON "goal"("userId", "createdAt");

CREATE TABLE "goal_milestone" (
  "id" UUID NOT NULL PRIMARY KEY,
  "goalId" UUID NOT NULL REFERENCES "goal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" VARCHAR(200) NOT NULL,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "goal_milestone_goalId_createdAt_idx" ON "goal_milestone"("goalId", "createdAt");

CREATE TABLE "goal_task" (
  "id" UUID NOT NULL PRIMARY KEY,
  "milestoneId" UUID NOT NULL REFERENCES "goal_milestone"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" VARCHAR(200) NOT NULL,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "goal_task_milestoneId_createdAt_idx" ON "goal_task"("milestoneId", "createdAt");

CREATE TABLE "goal_work_session" (
  "id" UUID NOT NULL PRIMARY KEY,
  "goalId" UUID NOT NULL REFERENCES "goal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" UUID NOT NULL REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "runningSince" TIMESTAMP(3),
  "elapsedMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "endedAt" TIMESTAMP(3),
  CONSTRAINT "goal_session_elapsed_check" CHECK ("elapsedMs" >= 0),
  CONSTRAINT "goal_session_ended_check" CHECK ("endedAt" IS NULL OR "runningSince" IS NULL)
);
CREATE INDEX "goal_work_session_goalId_startedAt_idx" ON "goal_work_session"("goalId", "startedAt");
-- Paused sessions remain open, preventing a second goal session in another tab.
CREATE UNIQUE INDEX "goal_work_session_one_open_per_user" ON "goal_work_session"("userId") WHERE "endedAt" IS NULL;
