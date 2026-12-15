-- CreateTable
CREATE TABLE "routine_item" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "startTime" VARCHAR(5) NOT NULL,
    "endTime" VARCHAR(5) NOT NULL,
    "days" INTEGER[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "routine_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "routine_item_userId_idx" ON "routine_item"("userId");

-- AddForeignKey
ALTER TABLE "routine_item" ADD CONSTRAINT "routine_item_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
