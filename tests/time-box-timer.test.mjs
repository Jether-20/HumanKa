import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const HOUR = 3_600_000;
const at = (time, date = "2026-12-14") => new Date(`${date}T${time}:00+08:00`);

/** In-memory sessions with the same one-open-session rule as the database. */
function setup() {
  const userId = randomUUID();
  const newBox = (status = "TODO") => {
    const task = { id: randomUUID(), userId, status, archivedAt: null, updatedAt: new Date(0), startDate: new Date("2026-12-14"), dueDate: new Date("2026-12-14") };
    return { id: randomUUID(), userId, date: new Date("2026-12-14"), task };
  };
  const boxes = [newBox(), newBox()];
  const sessions = [];
  const events = [];
  const state = { session: { user: { id: userId, role: "user", emailVerified: true } } };
  const matches = (where) => (row) => row.userId === where.userId
    && (where.id === undefined || row.id === where.id)
    && (where.endedAt === undefined || row.endedAt === null)
    && (where.goalId === undefined || row.goalId === where.goalId)
    && (typeof where.timeBoxId !== "string" || row.timeBoxId === where.timeBoxId)
    && (typeof where.timeBoxId !== "object" || row.timeBoxId !== null)
    && (where.timeBox === undefined || boxes.find((box) => box.id === row.timeBoxId)?.task.id === where.timeBox.taskId);
  const patch = ({ where, data }) => { Object.assign(sessions.find((row) => row.id === where.id), data); return { count: 1 }; };
  const prisma = {
    $queryRaw: async () => [],
    $transaction: async (callback) => callback(prisma),
    goalWorkSession: {
      findFirst: async ({ where }) => { const row = sessions.find(matches(where)); return row ? { ...row } : null; },
      create: async ({ data }) => {
        assert.ok(!sessions.some((row) => !row.endedAt), "only one open session per user");
        sessions.push({ id: randomUUID(), goalId: null, timeBoxId: null, elapsedMs: 0, pendingMs: 0, endedAt: null, ...data });
      },
      update: async (args) => patch(args),
      updateMany: async (args) => patch(args),
    },
    timeBox: { findFirst: async ({ where }) => boxes.find((box) => box.id === where.id && box.userId === where.userId && !box.task.archivedAt) ?? null },
    task: {
      findFirst: async ({ where }) => {
        const task = boxes.find((box) => box.task.id === where.id && box.userId === where.userId)?.task;
        return task ? { ...task } : null;
      },
      update: async ({ where, data }) => { Object.assign(boxes.find((box) => box.task.id === where.id).task, data); },
      updateMany: async ({ where, data }) => { Object.assign(boxes.find((box) => box.task.id === where.id).task, data); return { count: 1 }; },
    },
    taskEvent: { create: async ({ data }) => { events.push(data); }, createMany: async ({ data }) => { events.push(...data); } },
  };
  // moveTask looks up the last position with the same findFirst.
  const findTask = prisma.task.findFirst;
  prisma.task.findFirst = async (args) => args.where.id ? findTask(args) : null;
  const auth = { api: { getSession: async () => state.session } };
  const load = typescriptLoader({
    "@/db/prisma": { prisma },
    "@/lib/auth": { auth },
    "@/lib/task-expiry": { expireTasks: async () => 0 },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath() {} },
  });
  const call = (action, values) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return action(data);
  };
  const plan = load("lib/actions/time-boxing.ts");
  const { moveTask } = load("lib/actions/tasks.ts");
  const { POST } = load("app/api/goals/timer/route.ts");
  return {
    boxes, sessions, events, state, userId,
    timer: (box, operation) => call(plan.runBoxTimer, { id: box.id, operation }),
    verify: (values) => call(plan.verifyBoxFocus, values),
    finish: (box) => call(moveTask, { id: box.task.id, status: "COMPLETED" }),
    post: (operation, target) => POST(new Request("http://localhost/api/goals/timer", { method: "POST", body: new URLSearchParams({ operation, target }) })),
  };
}

test("starting, pausing, continuing, and finishing a box adds up its focused time", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  const [box] = f.boxes;
  assert.deepEqual(await f.timer(box, "start"), { ok: true });
  assert.equal(box.task.status, "IN_PROGRESS");
  assert.deepEqual(f.events[0].payload, { from: "TODO", to: "IN_PROGRESS" });
  assert.equal(f.sessions[0].timeBoxId, box.id);
  assert.equal(f.sessions[0].goalId, null);

  t.mock.timers.setTime(at("09:20").getTime());
  assert.deepEqual(await f.timer(box, "start"), { ok: true });
  assert.equal(f.sessions.length, 1, "a repeated start does not open another session");
  assert.deepEqual(await f.timer(box, "pause"), { ok: true });
  assert.ok(f.sessions[0].endedAt, "pausing frees the timer slot");

  t.mock.timers.setTime(at("10:00").getTime());
  assert.deepEqual(await f.timer(box, "start"), { ok: true });
  assert.equal(f.events.length, 1, "continuing does not move the task again");
  t.mock.timers.setTime(at("10:15").getTime());
  // Finishing from the board stops the timer too.
  assert.deepEqual(await f.finish(box), { ok: true });
  assert.ok(f.sessions.every((session) => session.endedAt && session.runningSince === null));
  assert.equal(f.sessions.reduce((sum, session) => sum + session.elapsedMs, 0), 35 * 60_000);
  assert.equal((await f.timer(box, "start")).ok, false, "a finished box cannot be timed");
});

test("one timer at a time: running ones block, paused boxes give way, paused goals do not", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  const [first, second] = f.boxes;
  await f.timer(first, "start");
  assert.equal((await f.timer(second, "start")).ok, false);
  assert.equal((await f.timer(second, "pause")).ok, false);

  t.mock.timers.setTime(at("09:10").getTime());
  await f.post("pause", `box:${first.id}`);
  assert.equal(f.sessions[0].endedAt, null, "closing a tab only pauses");
  assert.deepEqual(await f.timer(second, "start"), { ok: true });
  assert.ok(f.sessions[0].endedAt);
  assert.equal(f.sessions[0].elapsedMs, 10 * 60_000);

  const g = setup();
  g.sessions.push({ id: randomUUID(), userId: g.userId, goalId: randomUUID(), timeBoxId: null, elapsedMs: 5, pendingMs: 0, runningSince: null, endedAt: null });
  assert.equal((await g.timer(g.boxes[0], "start")).ok, false);
  assert.equal(g.sessions.length, 1);
  assert.equal(g.boxes[0].task.status, "TODO");
});

test("box timers require the owner and today's box", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  for (const session of [null, { user: { id: f.userId, role: "admin", emailVerified: true } }, { user: { id: randomUUID(), role: "user", emailVerified: true } }]) {
    f.state.session = session;
    assert.equal((await f.timer(f.boxes[0], "start")).ok, false);
  }
  f.state.session = { user: { id: f.userId, role: "user", emailVerified: true } };
  t.mock.timers.setTime(at("09:00", "2026-12-15").getTime());
  assert.equal((await f.timer(f.boxes[0], "start")).ok, false);
  assert.equal(f.sessions.length, 0);
});

test("idle time on a box is reserved until its owner verifies it", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  const [box] = f.boxes;
  await f.timer(box, "start");
  t.mock.timers.setTime(at("11:00").getTime());
  assert.deepEqual(await f.finish(box), { ok: true });
  const [session] = f.sessions;
  assert.deepEqual([session.elapsedMs, session.pendingMs], [HOUR, HOUR]);

  const owner = f.state.session;
  f.state.session = { user: { id: randomUUID(), role: "user", emailVerified: true } };
  assert.equal((await f.verify({ id: session.id, mode: "all" })).ok, false);
  f.state.session = owner;
  assert.deepEqual(await f.verify({ id: session.id, mode: "custom", hours: "1", minutes: "30" }), { ok: true });
  assert.deepEqual([session.elapsedMs, session.pendingMs], [1.5 * HOUR, 0]);
  assert.equal((await f.verify({ id: session.id, mode: "all" })).ok, false);
});

test("the timer endpoint reports whether a target is still open", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  const [box] = f.boxes;
  const target = `box:${box.id}`;
  await f.timer(box, "start");
  t.mock.timers.setTime(at("10:30").getTime());
  const before = { ...f.sessions[0] };
  assert.deepEqual(await (await f.post("status", target)).json(), { open: true, needsVerify: false });
  assert.deepEqual(f.sessions[0], before, "a status check is not activity");
  assert.deepEqual(await (await f.post("activity", target)).json(), { open: true, needsVerify: true });
  await f.timer(box, "pause");
  assert.deepEqual(await (await f.post("status", target)).json(), { open: false, needsVerify: false });
  assert.deepEqual(await (await f.post("status", box.id)).json(), { open: false, needsVerify: false });
  for (const [operation, id] of [["stop", target], ["pause", "box:nope"], ["pause", ""]]) assert.equal((await f.post(operation, id)).status, 400);
});

test("a goal timer replaces a paused box but not a running one", async () => {
  const userId = randomUUID();
  const goal = { id: randomUUID(), userId, startDate: new Date("2020-01-01"), startedAt: new Date(), archivedAt: null, completedAt: null };
  const open = { id: randomUUID(), userId, goalId: null, timeBoxId: randomUUID(), elapsedMs: 0, pendingMs: 0, runningSince: new Date(), lastActivityAt: new Date(), endedAt: null };
  const created = [];
  const prisma = {
    $queryRaw: async () => [],
    $transaction: async (callback) => callback(prisma),
    goal: { findFirst: async () => goal },
    goalWorkSession: {
      findFirst: async () => open,
      update: async ({ data }) => { Object.assign(open, data); },
      create: async ({ data }) => { created.push(data); },
    },
  };
  const { mutateGoal } = typescriptLoader({
    "@/db/prisma": { prisma },
    "@/lib/auth": { auth: { api: { getSession: async () => ({ user: { id: userId, role: "user", emailVerified: true } }) } } },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath() {} },
  })("lib/actions/goals.ts");
  const data = new FormData();
  data.set("operation", "start");
  data.set("goalId", goal.id);
  assert.equal((await mutateGoal(data)).ok, false);
  open.runningSince = null;
  assert.equal((await mutateGoal(data)).ok, true);
  assert.ok(open.endedAt);
  assert.equal(created[0].goalId, goal.id);
});

test("the migration keeps goal sessions and requires exactly one owner", async () => {
  const db = new PGlite();
  try {
    const migrations = new URL("../prisma/migrations/", import.meta.url);
    const names = readdirSync(migrations).filter((entry) => /^\d/.test(entry)).sort();
    const apply = async (list) => { for (const name of list) await db.exec(readFileSync(new URL(`${name}/migration.sql`, migrations), "utf8")); };
    await apply(names.filter((name) => name < "20261226000000"));
    const [user, goal, task, item, box, kept] = Array.from({ length: 6 }, () => randomUUID());
    await db.query(`INSERT INTO "user" (id, name, email, "firstName", "lastName", birthdate, "updatedAt") VALUES ($1, 'T', 't@example.test', 'T', 'U', '2000-01-01', NOW())`, [user]);
    await db.query(`INSERT INTO goal (id, "userId", title, description, "startDate", "updatedAt") VALUES ($1, $2, 'G', 'D', '2026-10-08', NOW())`, [goal, user]);
    await db.query(`INSERT INTO goal_work_session (id, "goalId", "userId", "elapsedMs", "endedAt") VALUES ($1, $2, $3, 1000, NOW())`, [kept, goal, user]);
    await apply(names.filter((name) => name >= "20261226000000"));
    assert.equal((await db.query(`SELECT "elapsedMs" FROM goal_work_session WHERE id = $1`, [kept])).rows[0].elapsedMs, 1000);

    await db.query(`INSERT INTO task (id, "userId", title, position, "startDate", "updatedAt") VALUES ($1, $2, 'T', 0, '2026-12-14', NOW())`, [task, user]);
    await db.query(`INSERT INTO plan_item (id, "userId", title, "updatedAt") VALUES ($1, $2, 'T', NOW())`, [item, user]);
    await db.query(`INSERT INTO time_box (id, "userId", "itemId", "taskId", date, "plannedStart", "plannedEnd") VALUES ($1, $2, $3, $4, '2026-12-14', '10:00', '11:00')`, [box, user, item, task]);
    const insert = (goalId, boxId) => db.query(`INSERT INTO goal_work_session (id, "goalId", "timeBoxId", "userId") VALUES ($1, $2, $3, $4)`, [randomUUID(), goalId, boxId, user]);
    await assert.rejects(insert(null, null), { code: "23514" });
    await assert.rejects(insert(goal, box), { code: "23514" });
    await insert(null, box);
    await assert.rejects(insert(goal, null), { code: "23505" });
  } finally {
    await db.close();
  }
});
