-- Keep legacy schedules' exact start times without inventing an end time.
ALTER TABLE "schedule" ADD COLUMN "endTime" VARCHAR(5);
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_end_time_range"
    CHECK ("endTime" IS NULL OR (
        "endTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        AND "endTime" > "time"
    ));
