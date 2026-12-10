CREATE TABLE "focus_year_goal" (
  "userId" UUID NOT NULL REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "year" INTEGER NOT NULL,
  "hours" INTEGER NOT NULL,
  CONSTRAINT "focus_year_goal_pkey" PRIMARY KEY ("userId", "year")
);
