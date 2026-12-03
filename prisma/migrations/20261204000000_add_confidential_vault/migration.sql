CREATE TABLE "vault" (
  "userId" UUID NOT NULL PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kdfSalt" BYTEA NOT NULL,
  "dekByPassword" BYTEA NOT NULL,
  "dekByServer" BYTEA NOT NULL,
  "failedAttempts" INTEGER NOT NULL DEFAULT 0,
  "lockedUntil" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "confidential_entry" (
  "id" UUID NOT NULL PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "vault"("userId") ON DELETE CASCADE ON UPDATE CASCADE,
  "payload" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "confidential_entry_userId_createdAt_idx" ON "confidential_entry"("userId", "createdAt");
