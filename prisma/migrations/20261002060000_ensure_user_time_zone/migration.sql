-- The restored historical migration is a no-op, while existing deployments
-- may already have this column. Support both fresh and existing databases
-- without modifying applied migration history or clearing saved timezones.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "timeZone" TEXT;
