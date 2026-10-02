import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("timezone migration supports fresh databases and preserves existing zones", async () => {
  const db = new PGlite();
  const migration = readFileSync(new URL("../prisma/migrations/20261002060000_ensure_user_time_zone/migration.sql", import.meta.url), "utf8");
  try {
    await db.exec('CREATE TABLE "user" (id TEXT PRIMARY KEY); INSERT INTO "user" VALUES (\'test\');');
    await db.exec(migration);
    assert.equal((await db.query('SELECT "timeZone" FROM "user"')).rows[0].timeZone, null);
    await db.exec('UPDATE "user" SET "timeZone" = \'Asia/Manila\';');
    await db.exec(migration);
    assert.equal((await db.query('SELECT "timeZone" FROM "user"')).rows[0].timeZone, "Asia/Manila");
  } finally {
    await db.close();
  }
});
