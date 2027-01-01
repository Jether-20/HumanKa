import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const load = typescriptLoader();
const { createScheduleSchema, updateScheduleSchema } = load("lib/schedule-validation.ts");
const { formatScheduleTimeRange } = load("lib/schedule-calendar.ts");
const { moveTaskSchema } = load("lib/validators.ts");
const { scheduleIncludesDay, isUnfinished } = load("lib/task-lifecycle.ts");

test("schedule dates are required, ordered, real dates; MISSED cannot be submitted", () => {
  const input = { title: "Plan", notes: "", date: "2099-09-24", endDate: "2099-09-26", time: "10:50", endTime: "12:00", priority: "HIGH", status: "IN_PROGRESS" };
  assert.equal(createScheduleSchema.safeParse(input).success, true);
  for (const change of [{ endDate: undefined }, { endDate: "2099-09-23" }, { date: "2099-02-30" }, { status: "MISSED" }]) {
    assert.equal(createScheduleSchema.safeParse({ ...input, ...change }).success, false);
  }
  assert.equal(moveTaskSchema.safeParse({ id: randomUUID(), status: "MISSED" }).success, false);
  for (const status of ["TODO", "IN_PROGRESS", "COMPLETED"]) {
    assert.equal(moveTaskSchema.safeParse({ id: randomUUID(), status }).success, true);
  }
});

test("date ranges include both endpoints, and an open task is unfinished only from the next day", () => {
  for (const day of ["2026-09-24", "2026-09-25", "2026-09-26"]) {
    assert.equal(scheduleIncludesDay("2026-09-24", "2026-09-26", day), true);
  }
  for (const day of ["2026-09-23", "2026-09-27"]) {
    assert.equal(scheduleIncludesDay("2026-09-24", "2026-09-26", day), false);
  }
  for (const status of ["TODO", "IN_PROGRESS"]) {
    assert.equal(isUnfinished(status, "2026-12-31", "2026-12-31"), false);
    assert.equal(isUnfinished(status, "2026-12-31", "2027-01-01"), true);
  }
  for (const status of ["COMPLETED", "MISSED"]) assert.equal(isUnfinished(status, "2026-12-31", "2027-01-01"), false);
});

test("add and edit require a valid end time after the start time", () => {
  const input = { id: randomUUID(), title: "Plan", notes: "", date: "2099-09-24", endDate: "2099-09-24", time: "10:50", endTime: "12:00", priority: "HIGH", status: "TODO" };
  for (const schema of [createScheduleSchema, updateScheduleSchema]) {
    assert.equal(schema.safeParse(input).success, true);
    for (const endTime of [undefined, "", "09:00", "10:50", "24:00", "12:60"]) {
      assert.equal(schema.safeParse({ ...input, endTime }).success, false);
    }
    assert.equal(schema.safeParse({ ...input, time: "00:00", endTime: "00:01" }).success, true);
    assert.equal(schema.safeParse({ ...input, time: "23:58", endTime: "23:59" }).success, true);
  }
  assert.equal(formatScheduleTimeRange("10:50", "12:00"), "10:50 AM – 12:00 PM");
  assert.equal(formatScheduleTimeRange("10:50", null), "10:50 AM");
});

test("PostgreSQL migrations preserve existing data", async () => {
  // This database is in memory. No DATABASE_URL, account, or remote data is used.
  const db = new PGlite();
  try {
    const migrations = new URL("../prisma/migrations/", import.meta.url);
    const names = readdirSync(migrations).filter((name) => /^\d/.test(name)).sort();
    for (const name of names.filter((name) => name < "20260924090000")) {
      await db.exec(readFileSync(new URL(`${name}/migration.sql`, migrations), "utf8"));
    }
    const userId = randomUUID();
    const otherUserId = randomUUID();
    for (const id of [userId, otherUserId]) {
      await db.query(`INSERT INTO "user" (id, name, email, "firstName", "lastName", birthdate, "updatedAt") VALUES ($1, 'Test', $2, 'Test', 'User', '2000-01-01', NOW())`, [id, `${id}@example.test`]);
    }
    const legacyId = randomUUID();
    const scheduleId = randomUUID();
    await db.query(`INSERT INTO task (id, "userId", title, position, "createdAt", "updatedAt") VALUES ($1, $2, 'Undated legacy task', 0, '2026-09-23 16:30:00', NOW())`, [legacyId, userId]);
    await db.query(`INSERT INTO schedule (id, "userId", title, notes, date, time, priority, "createdAt", "updatedAt") VALUES ($1, $2, 'Existing schedule', 'Keep these notes', '2026-09-24', '10:50', 'HIGH', '2026-09-23 03:00:00', NOW())`, [scheduleId, userId]);
    for (const name of names.filter((name) => name >= "20260924090000")) {
      await db.exec(readFileSync(new URL(`${name}/migration.sql`, migrations), "utf8"));
    }
    const legacy = (await db.query(`SELECT "startDate"::text, "dueDate"::text FROM task WHERE id = $1`, [legacyId])).rows[0];
    assert.deepEqual(legacy, { startDate: "2026-09-24", dueDate: "2026-09-24" });
    const linked = (await db.query(`SELECT t.id, t.title, t.notes, t.status, t.priority, t."dueDate"::text, t."dueTime" FROM schedule s JOIN task t ON t.id = s."taskId" WHERE s.id = $1`, [scheduleId])).rows[0];
    assert.equal(linked.title, "Existing schedule");
    assert.equal(linked.notes, "Keep these notes");
    assert.equal(linked.priority, "HIGH");
    assert.equal(linked.dueDate, "2026-09-24");
    assert.equal(linked.dueTime, "10:50");
    assert.equal(linked.status, "TODO");
    assert.equal((await db.query(`SELECT "endTime" FROM schedule WHERE id = $1`, [scheduleId])).rows[0].endTime, null);
    for (const end of ["09:00", "10:50", "25:00"]) {
      await assert.rejects(db.query(`UPDATE schedule SET "endTime" = $1 WHERE id = $2`, [end, scheduleId]), { code: "23514" });
    }
    await db.query(`UPDATE schedule SET "endTime" = '12:00' WHERE id = $1`, [scheduleId]);
    assert.equal((await db.query(`SELECT "endTime" FROM schedule WHERE id = $1`, [scheduleId])).rows[0].endTime, "12:00");

    assert.equal((await db.query(`SELECT count(*)::int AS count FROM task`)).rows[0].count, 2);
    assert.equal((await db.query(`SELECT count(*)::int AS count FROM schedule`)).rows[0].count, 1);
  } finally {
    await db.close();
  }
});
