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
  // Board tasks that were never planned, so they have no time box.
  const tasks = [newBox().task, newBox().task];
  const allTasks = () => [...boxes.map((box) => box.task), ...tasks];
  const sessions = [];
  const events = [];
  const state = { session: { user: { id: userId, role: "user", emailVerified: true } } };
  const matches = (where) => (row) => row.userId === where.userId
    && (where.id === undefined || row.id === where.id)
    && (where.endedAt === undefined || row.endedAt === null)
    && (where.goalId === undefined || row.goalId === where.goalId)
    && (typeof where.timeBoxId !== "string" || row.timeBoxId === where.timeBoxId)
    && (typeof where.timeBoxId !== "object" || row.timeBoxId !== null)
    && (where.taskId === undefined || row.taskId === where.taskId)
    && (where.OR === undefined || where.OR.some((option) => matches({ userId: where.userId, ...option })(row)))
    && (where.timeBox === undefined || boxes.find((box) => box.id === row.timeBoxId)?.task.id === where.timeBox.taskId);
  const patch = ({ where, data }) => { Object.assign(sessions.find((row) => row.id === where.id), data); return { count: 1 }; };
  const prisma = {
    $queryRaw: async () => [],
    $transaction: async (callback) => callback(prisma),
    goalWorkSession: {
      findFirst: async ({ where }) => { const row = sessions.find(matches(where)); return row ? { ...row } : null; },
      create: async ({ data }) => {
        assert.ok(!sessions.some((row) => !row.endedAt), "only one open session per user");
        sessions.push({ id: randomUUID(), goalId: null, timeBoxId: null, taskId: null, elapsedMs: 0, pendingMs: 0, endedAt: null, ...data });
      },
      findMany: async ({ where }) => sessions.filter(matches(where)),
      update: async (args) => patch(args),
      updateMany: async (args) => patch(args),
    },
    timeBox: { findFirst: async ({ where }) => where.itemId
      ? boxes.find((box) => box.itemId === where.itemId && box.task.id !== where.taskId.not && (box.task.status === "COMPLETED" || !box.task.archivedAt)) ?? null
      : boxes.find((box) => box.id === where.id && box.userId === where.userId && !box.task.archivedAt) ?? null },
    task: {
      findFirst: async ({ where }) => {
        const task = allTasks().find((item) => item.id === where.id && item.userId === where.userId && !!item.archivedAt === !!where.archivedAt);
        return task ? { ...task, timeBox: boxes.find((box) => box.task === task) ?? null, schedule: task.schedule ?? null } : null;
      },
      update: async ({ where, data }) => { Object.assign(allTasks().find((item) => item.id === where.id), data); },
      updateMany: async ({ where, data }) => { Object.assign(allTasks().find((item) => item.id === where.id), data); return { count: 1 }; },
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
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath() {} },
  });
  const call = (action, values) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return action(data);
  };
  const plan = load("lib/actions/time-boxing.ts");
  const { moveTask, runTaskTimer, archiveTask, continueTask, updateTask, restoreTask } = load("lib/actions/tasks.ts");
  const { POST } = load("app/api/goals/timer/route.ts");
  return {
    boxes, tasks, sessions, events, state, userId,
    taskTimer: (task, operation, minutes) => call(runTaskTimer, { id: task.id, operation, ...(minutes === undefined ? {} : { minutes }) }),
    move: (task, status) => call(moveTask, { id: task.id, status }),
    continueToday: (task) => call(continueTask, { id: task.id }),
    edit: (task, values) => call(updateTask, { id: task.id, title: "T", notes: "", dueTime: "", priority: "HIGH", ...values }),
    restore: (task) => call(restoreTask, { id: task.id }),
    archive: (task) => call(archiveTask, { id: task.id }),
    timer: (box, operation) => call(plan.runBoxTimer, { id: box.id, operation }),
    verify: (values) => call(plan.verifyFocus, values),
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

test("a board task counts up, pauses, continues, and stops when it leaves In Progress", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  const [task] = f.tasks;
  assert.deepEqual(await f.taskTimer(task, "start"), { ok: true, boxId: null });
  assert.equal(task.status, "IN_PROGRESS");
  assert.equal(task.timerTargetMs, null);
  assert.deepEqual([f.sessions[0].taskId, f.sessions[0].timeBoxId, f.sessions[0].goalId], [task.id, null, null]);

  t.mock.timers.setTime(at("09:10").getTime());
  assert.equal((await f.taskTimer(task, "pause")).ok, true);
  assert.equal((await f.taskTimer(task, "pause")).ok, false);
  t.mock.timers.setTime(at("09:30").getTime());
  await f.taskTimer(task, "continue");
  t.mock.timers.setTime(at("09:35").getTime());
  assert.deepEqual(await f.move(task, "COMPLETED"), { ok: true });
  assert.ok(f.sessions.every((session) => session.endedAt && !session.runningSince));
  assert.equal(f.sessions.reduce((sum, session) => sum + session.elapsedMs, 0), 15 * 60_000);
  assert.equal((await f.taskTimer(task, "start")).ok, false, "a finished task cannot be timed");

  const [, other] = f.tasks;
  await f.taskTimer(other, "start");
  assert.deepEqual(await f.archive(other), { ok: true });
  assert.ok(f.sessions.every((session) => session.endedAt), "deleting a task stops its timer");
});

test("a countdown starts from now and survives pausing", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  const [task] = f.tasks;
  await f.taskTimer(task, "start", "25");
  assert.equal(task.timerTargetMs, 25 * 60_000);
  t.mock.timers.setTime(at("09:10").getTime());
  await f.taskTimer(task, "pause");
  await f.taskTimer(task, "continue");
  assert.equal(task.timerTargetMs, 25 * 60_000, "continuing keeps the countdown");
  t.mock.timers.setTime(at("09:30").getTime());
  await f.taskTimer(task, "set", "5");
  assert.equal(task.timerTargetMs, 35 * 60_000, "more time is added to the 30 minutes already focused");
  assert.ok(f.sessions.at(-1).runningSince, "changing the display keeps it running");
  await f.taskTimer(task, "set");
  assert.equal(task.timerTargetMs, null);
  for (const minutes of ["0", "721", "1.5", "x"]) assert.equal((await f.taskTimer(task, "set", minutes)).ok, false);
});

test("board tasks share the one timer with boxes, and planned tasks use their box", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  const [box] = f.boxes;
  assert.deepEqual(await f.taskTimer(box.task, "start", "15"), { ok: true, boxId: box.id });
  assert.deepEqual([f.sessions[0].timeBoxId, f.sessions[0].taskId], [box.id, null]);
  assert.equal((await f.taskTimer(f.tasks[0], "start")).ok, false);
  assert.equal(f.tasks[0].status, "TODO");
  assert.equal(f.tasks[0].timerTargetMs, undefined, "a refused start changes nothing");
  assert.equal((await f.taskTimer(box.task, "pause")).ok, true);

  await f.taskTimer(f.tasks[0], "start");
  assert.equal((await f.timer(box, "start")).ok, false);
  assert.deepEqual(await (await f.post("status", `task:${f.tasks[0].id}`)).json(), { open: true, needsVerify: false });
  await f.post("pause", `task:${f.tasks[0].id}`);
  assert.equal(f.sessions.at(-1).runningSince, null);
});

test("task timers require the owner and a started task, and a missed one can still be stopped", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  const [task, later] = f.tasks;
  const owner = f.state.session;
  for (const session of [null, { user: { id: randomUUID(), role: "user", emailVerified: true } }]) {
    f.state.session = session;
    assert.equal((await f.taskTimer(task, "start")).ok, false);
  }
  f.state.session = owner;
  later.startDate = later.dueDate = new Date("2026-12-15");
  assert.equal((await f.taskTimer(later, "start")).ok, false);
  await f.taskTimer(task, "start");
  t.mock.timers.setTime(at("00:10", "2026-12-15").getTime());
  task.status = "MISSED";
  assert.equal((await f.taskTimer(task, "continue")).ok, false);
  assert.equal((await f.taskTimer(task, "pause")).ok, true);
});

test("starting and pausing show at once, before the server answers", () => {
  const load = typescriptLoader();
  const { applyTaskTimer, focusedMilliseconds } = load("lib/task-timer.ts");
  const { timeBoardTask } = load("lib/board-state.ts");
  const change = (operation, taskId, time) => ({ operation, taskId, title: "T", now: at(time) });
  const started = applyTaskTimer([], change("run", "a", "09:00"));
  assert.equal(focusedMilliseconds(started, at("09:10").getTime()), 600_000);
  assert.equal(applyTaskTimer(started, change("run", "b", "09:10")), started, "one timer at a time");
  assert.equal(applyTaskTimer(started, change("pause", "b", "09:10")), started);
  const paused = applyTaskTimer(started, change("pause", "a", "09:10"));
  assert.equal(focusedMilliseconds(paused, at("10:00").getTime()), 600_000);
  assert.ok(started[0].runningSince, "the rollback source is untouched");

  const task = { id: "a", status: "TODO", priority: "HIGH", position: 1, createdAt: at("08:00"), timerTargetMs: null };
  const board = { TODO: [task], IN_PROGRESS: [{ ...task, id: "b", position: 2 }], COMPLETED: [] };
  const timed = timeBoardTask(board, { id: "a", timerTargetMs: 60_000 });
  assert.deepEqual([timed.TODO.length, timed.IN_PROGRESS.map((item) => item.id), timed.IN_PROGRESS[0].timerTargetMs], [0, ["a", "b"], 60_000]);
  assert.equal(timeBoardTask(timed, { id: "a" }).IN_PROGRESS[0].timerTargetMs, 60_000, "continuing keeps the countdown");
  assert.equal(board.TODO.length, 1);
});

test("working past midnight keeps the task, its status, and its running timer", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("23:30") });
  const f = setup();
  const [task, other] = f.tasks;
  await f.taskTimer(task, "start");
  t.mock.timers.setTime(at("00:20", "2026-12-15").getTime());
  assert.equal(task.status, "IN_PROGRESS");
  assert.equal((await f.taskTimer(task, "pause")).ok, true);
  assert.equal(f.sessions[0].elapsedMs, 50 * 60_000);
  assert.equal((await f.taskTimer(task, "continue")).ok, true, "a late task can still be timed");

  const owner = f.state.session;
  f.state.session = { user: { id: randomUUID(), role: "user", emailVerified: true } };
  assert.equal((await f.continueToday(task)).ok, false);
  f.state.session = owner;
  f.events.length = 0;
  assert.deepEqual(await f.continueToday(task), { ok: true });
  assert.equal(task.dueDate.toISOString().slice(0, 10), "2026-12-15");
  assert.equal(task.startDate.toISOString().slice(0, 10), "2026-12-14", "the planned day stays");
  assert.equal(task.status, "IN_PROGRESS");
  assert.ok(f.sessions.at(-1).runningSince, "continuing does not stop the timer");
  assert.deepEqual(await f.continueToday(task), { ok: true });
  assert.deepEqual(f.events.map(({ type, payload }) => ({ type, payload })), [{ type: "DUE_DATE_CHANGED", payload: { from: "2026-12-14", to: "2026-12-15" } }], "a repeated click logs nothing");

  // Editing keeps the past date, but cannot pick another one.
  Object.assign(other, { title: "Old", notes: null, dueTime: null, priority: "HIGH" });
  assert.equal((await f.edit(other, { dueDate: "2026-12-13" })).ok, false);
  assert.equal((await f.edit(other, { dueDate: "2026-12-14" })).ok, true);
  assert.equal(other.title, "T");
  assert.deepEqual(await f.archive(task), { ok: true });
  assert.ok(f.sessions.every((session) => session.endedAt));
});

test("a scheduled task is archived from the board only once its day has passed", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("20:00") });
  const f = setup();
  const [task] = f.tasks;
  task.schedule = { id: randomUUID() };
  assert.equal((await f.archive(task)).ok, false);
  t.mock.timers.setTime(at("00:10", "2026-12-15").getTime());
  assert.equal((await f.archive(task)).ok, true);
  assert.ok(task.archivedAt);
});

test("restoring brings a task back as it was, unless its item was planned again", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("09:00") });
  const f = setup();
  const [task] = f.tasks;
  assert.equal((await f.restore(task)).ok, false, "only archived tasks can be restored");
  await f.taskTimer(task, "start");
  await f.archive(task);
  const owner = f.state.session;
  f.state.session = { user: { id: randomUUID(), role: "user", emailVerified: true } };
  assert.equal((await f.restore(task)).ok, false);
  f.state.session = owner;
  assert.deepEqual(await f.restore(task), { ok: true });
  assert.deepEqual([task.archivedAt, task.status], [null, "IN_PROGRESS"]);
  assert.deepEqual([f.events.at(-1).type, f.events.at(-1).payload], ["RESTORED", { status: "IN_PROGRESS" }]);
  assert.ok(f.sessions.every((session) => session.endedAt), "its timer stays stopped");

  const [first, second] = f.boxes;
  first.itemId = second.itemId = randomUUID();
  first.task.archivedAt = new Date();
  assert.equal((await f.restore(first.task)).ok, false);
  second.task.archivedAt = new Date();
  assert.deepEqual(await f.restore(first.task), { ok: true });
});

test("the board shows open tasks however late, and sessions follow the same rule", async () => {
  const queries = [];
  const { getBoard, getBoardSessions } = typescriptLoader({ "@/db/prisma": { prisma: {
    task: { findMany: async ({ where }) => { queries.push(where); return [{ id: "a", status: "TODO" }, { id: "b", status: "COMPLETED" }]; } },
    goalWorkSession: { findMany: async ({ where }) => { queries.push(where.OR[2].task); return []; } },
  } } })("lib/tasks.ts");
  const now = at("00:20", "2026-12-15");
  const board = await getBoard("u", now);
  assert.deepEqual([board.TODO.length, board.IN_PROGRESS.length, board.COMPLETED.length], [1, 0, 1]);
  await getBoardSessions("u", now);
  const [{ userId, ...rule }, sessionRule] = queries;
  assert.equal(userId, "u");
  assert.deepEqual(rule, sessionRule);
  assert.equal("dueDate" in rule, false);
  assert.equal(rule.startDate.lte.toISOString(), "2026-12-15T00:00:00.000Z");
  assert.equal(rule.OR[1].completedAt.gte.getTime(), at("00:00", "2026-12-15").getTime(), "completed tasks still clear at midnight");
});

test("the timer face counts up, down, and into overtime", () => {
  const { timerFace } = typescriptLoader()("lib/task-timer.ts");
  assert.deepEqual(timerFace(61_000, null), { mode: "up", label: "00:01:01" });
  assert.deepEqual(timerFace(0, 1_500_000), { mode: "down", label: "00:25:00" });
  assert.deepEqual(timerFace(1_499_500, 1_500_000), { mode: "down", label: "00:00:01" });
  assert.deepEqual(timerFace(1_500_000, 1_500_000), { mode: "over", label: "+00:00:00" });
  assert.deepEqual(timerFace(1_630_000, 1_500_000), { mode: "over", label: "+00:02:10" });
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
    const insert = (goalId, boxId, taskId = null) => db.query(`INSERT INTO goal_work_session (id, "goalId", "timeBoxId", "taskId", "userId") VALUES ($1, $2, $3, $4, $5)`, [randomUUID(), goalId, boxId, taskId, user]);
    await assert.rejects(insert(null, null), { code: "23514" });
    await assert.rejects(insert(goal, box), { code: "23514" });
    await assert.rejects(insert(null, box, task), { code: "23514" });
    await insert(null, box);
    await assert.rejects(insert(goal, null), { code: "23505" });
    await assert.rejects(insert(null, null, task), { code: "23505" });
    await db.query(`UPDATE goal_work_session SET "endedAt" = NOW()`);
    await insert(null, null, task);
  } finally {
    await db.close();
  }
});
