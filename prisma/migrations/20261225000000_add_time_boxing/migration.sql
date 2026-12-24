ALTER TABLE "user" ADD COLUMN "dailyTaskLimit" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "user" ADD CONSTRAINT "user_daily_task_limit_range"
    CHECK ("dailyTaskLimit" BETWEEN 1 AND 5);

CREATE TABLE "plan_item" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "dueSoon" BOOLEAN,
    "matters" BOOLEAN,
    "waitUntil" DATE,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plan_item_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "time_box" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "plannedStart" VARCHAR(5) NOT NULL,
    "plannedEnd" VARCHAR(5) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "time_box_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "time_box_planned_range" CHECK (
        "plannedStart" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        AND "plannedEnd" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        AND "plannedEnd" > "plannedStart"
    )
);

CREATE INDEX "plan_item_userId_archivedAt_idx" ON "plan_item"("userId", "archivedAt");
CREATE UNIQUE INDEX "time_box_taskId_key" ON "time_box"("taskId");
CREATE INDEX "time_box_userId_date_idx" ON "time_box"("userId", "date");
CREATE INDEX "time_box_itemId_idx" ON "time_box"("itemId");

ALTER TABLE "plan_item" ADD CONSTRAINT "plan_item_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "time_box" ADD CONSTRAINT "time_box_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "time_box" ADD CONSTRAINT "time_box_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "plan_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "time_box" ADD CONSTRAINT "time_box_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
