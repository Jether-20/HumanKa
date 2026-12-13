-- Idle guard: time after an hour without activity is reserved in "pendingMs"
-- until the user verifies how much of it was real focus.
ALTER TABLE "goal_work_session"
  ADD COLUMN "lastActivityAt" TIMESTAMP(3),
  ADD COLUMN "pendingMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD CONSTRAINT "goal_session_pending_check" CHECK ("pendingMs" >= 0);
