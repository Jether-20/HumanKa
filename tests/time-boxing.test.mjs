import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const load = typescriptLoader();
const { rankItems, busyIntervals, freeGaps, fitBoxes, slotsAreFree, hasBoxStarted, timeOf } = load("lib/time-boxing.ts");
const { brainDumpSchema, savePlanSchema, dailyLimitSchema } = load("lib/time-boxing-validation.ts");
const { calendarDayKey } = load("lib/calendar.ts");

/** 2026-12-14 is a Monday. */
const at = (time, date = "2026-12-14") => new Date(`${date}T${time}:00+08:00`);
const item = (id, dueSoon, matters, extra = {}) => ({ id, dueSoon, matters, timesPlanned: 0, createdAt: new Date(0), ...extra });
const block = (startTime, endTime, days = [1]) => ({ id: startTime, title: startTime, startTime, endTime, days });

test("ranking follows the matrix, then repeat planning, then age; unanswered items are left out", () => {
  const ranked = rankItems([
    item("neither", false, false), item("due", true, false), item("unanswered", true, null),
    item("matters-new", false, true, { createdAt: new Date(5) }), item("matters-old", false, true),
    item("matters-moved", false, true, { timesPlanned: 2, createdAt: new Date(9) }), item("both", true, true),
  ]);
  assert.deepEqual(ranked.map(({ id }) => id), ["both", "matters-moved", "matters-old", "matters-new", "due", "neither"]);
});

test("busy time merges routine, last night's sleep, and schedules", () => {
  const busy = busyIntervals([block("08:00", "17:00"), block("22:00", "06:00", [0, 1])],
    [{ time: "16:30", endTime: "18:00" }, { time: "20:00", endTime: null }], at("07:00"));
  assert.deepEqual(busy.map(({ start, end }) => [timeOf(start), end === 1440 ? "24:00" : timeOf(end)]),
    [["00:00", "06:00"], ["08:00", "18:00"], ["20:00", "21:00"], ["22:00", "24:00"]]);
});

test("boxes fill gaps in rank order from the next five-minute mark", () => {
  const busy = busyIntervals([block("08:00", "17:00"), block("22:00", "06:00")], [], at("07:12"));
  const { placed, unplaced } = fitBoxes([{ id: "a", minutes: 60 }, { id: "b", minutes: 30 }, { id: "c", minutes: 400 }], busy, at("07:12"));
  assert.deepEqual(placed.map(({ id, start, end }) => [id, timeOf(start), timeOf(end)]), [["a", "17:00", "18:00"], ["b", "07:15", "07:45"]]);
  assert.deepEqual(unplaced, ["c"]);
});

test("a full or finished day has no room", () => {
  const busy = busyIntervals([block("00:00", "23:59")], [], at("09:00"));
  assert.deepEqual(freeGaps(busy, at("09:00")), []);
  assert.deepEqual(freeGaps([], at("23:58")), []);
});

test("previewed slots are rejected when past, overlapping, or beyond the day", () => {
  const busy = [{ start: 600, end: 660 }];
  assert.equal(slotsAreFree([{ start: 540, end: 600 }, { start: 660, end: 700 }], busy, at("09:03")), true);
  assert.equal(slotsAreFree([{ start: 540, end: 600 }], busy, at("09:06")), false);
  assert.equal(slotsAreFree([{ start: 630, end: 690 }], busy, at("09:00")), false);
  assert.equal(slotsAreFree([{ start: 700, end: 760 }, { start: 750, end: 800 }], busy, at("09:00")), false);
  assert.equal(slotsAreFree([{ start: 1400, end: 1440 }], busy, at("09:00")), false);
});

test("a box starts when its task leaves To Do or its planned time arrives", () => {
  const box = { date: new Date("2026-12-14T00:00:00Z"), plannedStart: "10:00" };
  assert.equal(hasBoxStarted("TODO", box, at("09:59")), false);
  assert.equal(hasBoxStarted("TODO", box, at("10:00")), true);
  assert.equal(hasBoxStarted("IN_PROGRESS", box, at("09:00")), true);
});

test("inputs are split, bounded, and deduplicated", () => {
  assert.deepEqual(brainDumpSchema.parse(" - Pay bill\r\n\n* Call Ana \n-5 degrees"), ["Pay bill", "Call Ana", "-5 degrees"]);
  for (const text of ["", " \n ", "x".repeat(201), Array(51).fill("x").join("\n")]) assert.equal(brainDumpSchema.safeParse(text).success, false);
  for (const limit of ["0", "6", "2.5"]) assert.equal(dailyLimitSchema.safeParse({ limit }).success, false);
  const id = randomUUID();
  assert.equal(savePlanSchema.safeParse([{ id, start: 0, minutes: 60 }, { id, start: 60, minutes: 60 }]).success, false);
});

function planning({ limit = 3, planned = 0, waiting, schedules = [], box = null }) {
  const userId = randomUUID();
  const writes = {};
  const wheres = {};
  const record = (name) => async ({ data }) => { writes[name] = data; return { count: 1 }; };
  const state = { session: { user: { id: userId, role: "user", emailVerified: true } } };
  const prisma = {
    $queryRaw: async () => [],
    $transaction: async (callback) => callback(prisma),
    user: { findUniqueOrThrow: async () => ({ dailyTaskLimit: limit }) },
    planItem: {
      findMany: async ({ where }) => { wheres.items = where; return waiting.filter(({ id }) => where.id.in.includes(id)); },
      update: async ({ where, data }) => { wheres.itemUpdate = where; writes.item = data; },
    },
    routineItem: { findMany: async () => [] },
    schedule: { findMany: async () => schedules, createMany: record("schedules") },
    task: { createMany: record("tasks"), updateMany: record("taskUpdate") },
    timeBox: {
      count: async () => planned,
      createMany: record("boxes"),
      findFirst: async ({ where }) => { wheres.box = where; return box; },
    },
    taskEvent: { createMany: record("events"), create: record("event") },
  };
  const actions = typescriptLoader({
    "@/db/prisma": { prisma },
    "@/lib/auth": { auth: { api: { getSession: async () => state.session } } },
    "@/lib/task-expiry": { expireTasks: async () => 0 },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath() {} },
  })("lib/actions/time-boxing.ts");
  return { actions, userId, writes, wheres, state };
}

test("saving a plan creates linked rows and enforces owner, limit, answers, and free time", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const answered = { id: randomUUID(), title: "Ship it", dueSoon: true, matters: true };
  const unanswered = { id: randomUUID(), title: "Vague", dueSoon: null, matters: true };
  const slot = { id: answered.id, start: 600, minutes: 60 };

  const f = planning({ waiting: [answered] });
  assert.deepEqual(await f.actions.savePlan([slot]), { ok: true });
  assert.equal(f.wheres.items.userId, f.userId);
  assert.equal(f.writes.tasks[0].priority, "HIGH");
  assert.equal(f.writes.schedules[0].taskId, f.writes.tasks[0].id);
  assert.equal(f.writes.boxes[0].taskId, f.writes.tasks[0].id);
  assert.equal(f.writes.boxes[0].itemId, answered.id);
  assert.deepEqual([f.writes.boxes[0].plannedStart, f.writes.boxes[0].plannedEnd], ["10:00", "11:00"]);
  assert.equal(f.writes.boxes[0].date.toISOString().slice(0, 10), calendarDayKey(new Date()));

  assert.equal(f.writes.boxes[0].estimateMinutes, null);
  const stretched = planning({ waiting: [answered] });
  assert.deepEqual(await stretched.actions.savePlan([{ ...slot, minutes: 90, estimate: 60 }]), { ok: true });
  assert.equal(stretched.writes.boxes[0].plannedEnd, "11:30");
  assert.equal(stretched.writes.boxes[0].estimateMinutes, 60);

  const rejected = [
    [{ waiting: [answered], planned: 3 }, slot],
    [{ waiting: [] }, slot],
    [{ waiting: [unanswered] }, { ...slot, id: unanswered.id }],
    [{ waiting: [answered], schedules: [{ time: "10:30", endTime: "11:30" }] }, slot],
    [{ waiting: [answered] }, { ...slot, start: 480 }],
  ];
  for (const [setup, box] of rejected) {
    const g = planning(setup);
    assert.equal((await g.actions.savePlan([box])).ok, false);
    assert.deepEqual(g.writes, {});
  }
  for (const session of [null, { user: { id: f.userId, role: "admin", emailVerified: true } }]) {
    const g = planning({ waiting: [answered] });
    g.state.session = session;
    assert.equal((await g.actions.savePlan([slot])).ok, false);
    assert.deepEqual(g.writes, {});
  }
});

test("moving a box archives its task and holds the item until tomorrow", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("23:30") });
  const box = { id: randomUUID(), itemId: randomUUID(), task: { id: randomUUID(), status: "TODO", updatedAt: new Date() } };
  const data = new FormData();
  data.set("id", box.id);
  const f = planning({ waiting: [], box });
  assert.deepEqual(await f.actions.moveBoxToAnotherDay(data), { ok: true });
  assert.equal(f.wheres.box.userId, f.userId);
  assert.equal(f.wheres.itemUpdate.userId, f.userId);
  assert.ok(f.writes.taskUpdate.archivedAt instanceof Date);
  assert.equal(f.writes.event.type, "ARCHIVED");
  assert.equal(f.writes.item.waitUntil.toISOString().slice(0, 10), "2026-12-15");
  assert.equal((await planning({ waiting: [] }).actions.moveBoxToAnotherDay(data)).ok, false);
});

test("the migration applies and its constraints hold", async () => {
  const db = new PGlite();
  try {
    const migrations = new URL("../prisma/migrations/", import.meta.url);
    for (const name of readdirSync(migrations).filter((entry) => /^\d/.test(entry)).sort()) {
      await db.exec(readFileSync(new URL(`${name}/migration.sql`, migrations), "utf8"));
    }
    const [userId, taskId, itemId] = [randomUUID(), randomUUID(), randomUUID()];
    await db.query(`INSERT INTO "user" (id, name, email, "firstName", "lastName", birthdate, "updatedAt") VALUES ($1, 'T', 't@example.test', 'T', 'U', '2000-01-01', NOW())`, [userId]);
    assert.equal((await db.query(`SELECT "dailyTaskLimit" FROM "user"`)).rows[0].dailyTaskLimit, 3);
    for (const limit of [0, 6]) await assert.rejects(db.query(`UPDATE "user" SET "dailyTaskLimit" = $1`, [limit]), { code: "23514" });
    await db.query(`INSERT INTO task (id, "userId", title, position, "startDate", "updatedAt") VALUES ($1, $2, 'T', 0, '2026-12-14', NOW())`, [taskId, userId]);
    await db.query(`INSERT INTO plan_item (id, "userId", title, "updatedAt") VALUES ($1, $2, 'T', NOW())`, [itemId, userId]);
    const insert = (end) => db.query(`INSERT INTO time_box (id, "userId", "itemId", "taskId", date, "plannedStart", "plannedEnd") VALUES ($1, $2, $3, $4, '2026-12-14', '10:00', $5)`, [randomUUID(), userId, itemId, taskId, end]);
    await assert.rejects(insert("09:00"), { code: "23514" });
    await insert("11:00");
    await assert.rejects(insert("11:00"), { code: "23505" });
    for (const estimate of [4, 721]) await assert.rejects(db.query(`UPDATE time_box SET "estimateMinutes" = $1`, [estimate]), { code: "23514" });
  } finally {
    await db.close();
  }
});
