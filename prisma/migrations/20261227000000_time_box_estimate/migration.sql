-- The user's own guess, before any suggested extra time. Null when it equals
-- the planned length or was never recorded.
ALTER TABLE "time_box" ADD COLUMN "estimateMinutes" INTEGER;
ALTER TABLE "time_box" ADD CONSTRAINT "time_box_estimate_range"
    CHECK ("estimateMinutes" IS NULL OR "estimateMinutes" BETWEEN 5 AND 720);
