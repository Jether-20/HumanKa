import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const load = typescriptLoader();
const { applyGoalTimer, filterGoals, goalProgress, sessionMilliseconds, reservedMilliseconds, settleIdleSession, IDLE_RESERVE_MS, IDLE_PAUSE_MS, goalCalendarDays, focusTime, focusYear, focusByYear, yearPace, weekStartKey, goalStatus } = load("lib/goal-progress.ts");
const { goalInputSchema, focusGoalSchema, focusVerifySchema } = load("lib/goal-validation.ts");

test("progress counts tasks across uneven milestones and requires explicit milestone completion", () => {
  const milestones = [
    { completedAt: new Date(), tasks: Array.from({ length: 8 }, () => ({ completedAt: new Date() })) },
    { completedAt: null, tasks: Array.from({ length: 12 }, () => ({ completedAt: null })) },
  ];
  assert.deepEqual(goalProgress(milestones), { total: 20, completed: 8, remaining: 12, percent: 40, canComplete: false });
  assert.equal(goalProgress([]).percent, 0);
  assert.equal(goalProgress([]).canComplete, false);
  assert.equal(goalProgress([{ completedAt: new Date(), tasks: [] }]).canComplete, false);
  milestones[1].tasks.forEach((task) => task.completedAt = new Date());
  assert.equal(goalProgress(milestones).percent, 100);
  assert.equal(goalProgress(milestones).canComplete, false);
  milestones[1].completedAt = new Date();
  assert.equal(goalProgress(milestones).canComplete, true);
  assert.equal(goalProgress(milestones, new Date()).percent, 100);
});

test("timer excludes pauses, retains subsecond work, and calendar duration matches the example", () => {
  const start = Date.parse("2026-10-08T00:00:00Z");
  const running = { elapsedMs: 1500, runningSince: new Date(start) };
  assert.equal(sessionMilliseconds(running, start + 10_500), 12_000);
  const paused = { elapsedMs: 12_000, runningSince: null };
  assert.equal(sessionMilliseconds(paused, start + 60_000), 12_000);
  assert.equal(sessionMilliseconds({ ...paused, runningSince: new Date(start + 60_000) }, start + 65_000), 17_000);
  assert.equal(goalCalendarDays("2026-10-08", "2026-12-20"), 73);
  assert.equal(goalCalendarDays("2026-10-08", "2026-10-08"), 0);
  assert.equal(focusTime((95 + 130 + 45) * 60_000), "4h 30m");
});

test("goal list search ignores case and sorts by newest, target date, or progress", () => {
  const day = (n) => new Date(Date.UTC(2026, 10, n));
  const tasks = (done, total) => [{ completedAt: null, tasks: Array.from({ length: total }, (_, i) => ({ completedAt: i < done ? day(1) : null })) }];
  const goals = [
    { id: "old", title: "Read 12 books", createdAt: day(1), targetDate: null, completedAt: null, milestones: tasks(1, 4) },
    { id: "mid", title: "Learn TypeScript", createdAt: day(2), targetDate: day(30), completedAt: null, milestones: tasks(3, 4) },
    { id: "new", title: "Launch portfolio", createdAt: day(3), targetDate: day(20), completedAt: null, milestones: [] },
    { id: "dated", title: "Run a 10K", createdAt: day(4), targetDate: day(20), completedAt: null, milestones: tasks(1, 4) },
  ];
  const ids = (list) => list.map((goal) => goal.id);
  const original = ids(goals);
  assert.deepEqual(ids(filterGoals(goals, { query: "", sort: "newest" })), ["dated", "new", "mid", "old"]);
  // Same target date: newest first. No target date: last.
  assert.deepEqual(ids(filterGoals(goals, { query: "", sort: "target" })), ["dated", "new", "mid", "old"]);
  assert.deepEqual(ids(filterGoals(goals, { query: "", sort: "progress" })), ["mid", "dated", "old", "new"]);
  assert.deepEqual(ids(filterGoals(goals, { query: "  TYPESCRIPT ", sort: "newest" })), ["mid"]);
  assert.deepEqual(filterGoals(goals, { query: "nothing", sort: "newest" }), []);
  assert.deepEqual(ids(goals), original);
});

test("optimistic timer projection mirrors server transitions without mutating server props", () => {
  const t0 = new Date("2026-12-03T01:00:00Z");
  const at = (seconds) => new Date(t0.getTime() + seconds * 1000);
  const goals = [
    { id: "a", userId: "u", startedAt: null, workSessions: [] },
    { id: "b", userId: "u", startedAt: null, workSessions: [] },
  ];
  const original = structuredClone(goals);

  const started = applyGoalTimer(goals, { operation: "start", goalId: "a", now: t0 });
  assert.deepEqual(goals, original);
  assert.equal(started[0].startedAt, t0);
  assert.deepEqual(started[0].workSessions[0], { id: "optimistic-a", goalId: "a", userId: "u", startedAt: t0, runningSince: t0, lastActivityAt: t0, elapsedMs: 0, pendingMs: 0, endedAt: null });
  assert.equal(started[1], goals[1]);
  // One open session per user, as the database index enforces.
  assert.equal(applyGoalTimer(started, { operation: "start", goalId: "b", now: at(1) }), started);

  const paused = applyGoalTimer(started, { operation: "pause", goalId: "a", now: at(10) });
  assert.equal(paused[0].workSessions[0].elapsedMs, 10_000);
  assert.equal(paused[0].workSessions[0].runningSince, null);
  assert.equal(applyGoalTimer(paused, { operation: "pause", goalId: "a", now: at(20) }), paused);
  assert.equal(applyGoalTimer(paused, { operation: "pause", goalId: "b", now: at(20) }), paused);

  const resumed = applyGoalTimer(paused, { operation: "resume", goalId: "a", now: at(30) });
  assert.equal(resumed[0].workSessions[0].runningSince.getTime(), at(30).getTime());
  assert.equal(resumed[0].workSessions[0].lastActivityAt.getTime(), at(30).getTime());
  assert.equal(applyGoalTimer(resumed, { operation: "resume", goalId: "a", now: at(31) }), resumed);

  const stopped = applyGoalTimer(resumed, { operation: "stop", goalId: "a", now: at(35) });
  assert.deepEqual(stopped[0].workSessions[0], { ...resumed[0].workSessions[0], elapsedMs: 15_000, runningSince: null, endedAt: at(35) });
  assert.equal(applyGoalTimer(stopped, { operation: "stop", goalId: "a", now: at(40) }), stopped);
  assert.equal(stopped[0].startedAt, t0);
});

test("idle time past an hour is reserved, not counted, and the timer pauses at three hours", () => {
  const hour = 3_600_000;
  assert.equal(IDLE_RESERVE_MS, hour);
  assert.equal(IDLE_PAUSE_MS, 3 * hour);
  const start = Date.parse("2026-12-13T00:00:00Z");
  // Ran 10 minutes of earlier work; this run started at `start`, last activity 20 minutes in.
  const session = { elapsedMs: 10 * 60_000, pendingMs: 0, runningSince: new Date(start), lastActivityAt: new Date(start + 20 * 60_000) };
  const activityPlus = (h) => start + 20 * 60_000 + h * hour;

  // Half an hour idle: everything counts and nothing settles.
  assert.equal(sessionMilliseconds(session, activityPlus(0.5)), (10 + 20 + 30) * 60_000);
  assert.equal(reservedMilliseconds(session, activityPlus(0.5)), 0);
  assert.equal(settleIdleSession(session, activityPlus(0.5), true), null);

  // 1.5 hours idle: counting stops at the one-hour mark; half an hour is reserved.
  const capped = (10 + 20 + 60) * 60_000;
  assert.equal(sessionMilliseconds(session, activityPlus(1.5)), capped);
  assert.equal(reservedMilliseconds(session, activityPlus(1.5)), 0.5 * hour);
  // A page load does not settle before three hours; a returning user does, and keeps running.
  assert.equal(settleIdleSession(session, activityPlus(1.5), false), null);
  const back = new Date(activityPlus(1.5));
  assert.deepEqual(settleIdleSession(session, activityPlus(1.5), true), { elapsedMs: capped, pendingMs: 0.5 * hour, runningSince: back, lastActivityAt: back });

  // Three hours and five hours idle: paused at the three-hour mark with two hours reserved.
  for (const idle of [3, 5]) {
    assert.equal(sessionMilliseconds(session, activityPlus(idle)), capped);
    assert.equal(reservedMilliseconds(session, activityPlus(idle)), 2 * hour);
    for (const returning of [false, true]) {
      assert.deepEqual(settleIdleSession(session, activityPlus(idle), returning), { elapsedMs: capped, pendingMs: 2 * hour, runningSince: null });
    }
  }

  // Saved reserve adds up; paused sessions never settle again.
  const paused = { ...session, ...settleIdleSession(session, activityPlus(5), false) };
  assert.equal(reservedMilliseconds(paused, activityPlus(9)), 2 * hour);
  assert.equal(settleIdleSession(paused, activityPlus(9), true), null);

  // Sessions from before activity tracking measure idle time from the run's start.
  const legacy = { elapsedMs: 0, pendingMs: 0, runningSince: new Date(start), lastActivityAt: null };
  assert.equal(sessionMilliseconds(legacy, start + 4 * hour), hour);
  assert.deepEqual(settleIdleSession(legacy, start + 4 * hour, false), { elapsedMs: hour, pendingMs: 2 * hour, runningSince: null });
});

test("focus verification accepts all, none, or a custom total with valid minutes", () => {
  assert.equal(focusVerifySchema.safeParse({ mode: "all" }).success, true);
  assert.equal(focusVerifySchema.safeParse({ mode: "none" }).success, true);
  assert.deepEqual(focusVerifySchema.parse({ mode: "custom", hours: "3", minutes: "30" }), { mode: "custom", hours: 3, minutes: 30 });
  for (const bad of [{ mode: "custom", hours: "3" }, { mode: "custom", hours: "1", minutes: "60" }, { mode: "custom", hours: "-1", minutes: "0" }, { mode: "some" }]) {
    assert.equal(focusVerifySchema.safeParse(bad).success, false);
  }
});

test("goal validation rejects empty text, invalid calendar dates, and reversed ranges", () => {
  const valid = { title: "Goal", description: "Description", startDate: "2026-10-08", targetDate: "" };
  assert.equal(goalInputSchema.safeParse(valid).success, true);
  for (const patch of [{ title: " " }, { description: " " }, { startDate: "2026-02-30" }, { targetDate: "2026-10-07" }]) {
    assert.equal(goalInputSchema.safeParse({ ...valid, ...patch }).success, false);
  }
});

test("goal actions enforce ownership, completion, immutable history, and timer transitions", async () => {
  const userId = randomUUID();
  let session = { user: { id: userId, role: "user", emailVerified: true } };
  const task = { id: randomUUID(), title: "Task", completedAt: null };
  const milestone = { id: randomUUID(), title: "Milestone", completedAt: null, tasks: [task] };
  const goal = { id: randomUUID(), userId, title: "Goal", startDate: new Date("2020-01-01"), startedAt: null, archivedAt: null, completedAt: null, milestones: [milestone] };
  const sessions = [];
  let locks = 0;
  const prisma = {
    async $queryRaw() { locks++; },
    async $transaction(callback) { return callback(prisma); },
    goal: {
      async findFirst({ where }) { return where.userId === userId && where.id === goal.id ? goal : null; },
      async update({ data }) { Object.assign(goal, data); },
    },
    goalMilestone: {
      async findMany({ where }) { return where.goalId === goal.id ? goal.milestones : []; },
      async update({ data }) { Object.assign(milestone, data); },
    },
    goalTask: { async update({ data }) { Object.assign(task, data); } },
    goalWorkSession: {
      async findFirst() { return sessions.find((s) => !s.endedAt) ?? null; },
      async create({ data }) { sessions.push({ id: randomUUID(), elapsedMs: 0, endedAt: null, ...data }); },
      async update({ where, data }) { Object.assign(sessions.find((s) => s.id === where.id), data); },
    },
  };
  const { mutateGoal } = typescriptLoader({
    "@/db/prisma": { prisma }, "@/lib/auth": { auth: { api: { getSession: async () => session } } },
    "next/headers": { headers: async () => new Headers() }, "next/cache": { revalidatePath() {} },
  })("lib/actions/goals.ts");
  const act = (operation, itemId, extra = {}) => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ operation, goalId: goal.id, ...(itemId ? { itemId } : {}), ...extra })) form.set(key, value);
    return mutateGoal(form);
  };
  session = null;
  assert.equal((await act("start")).ok, false);
  session = { user: { id: randomUUID(), role: "user", emailVerified: true } };
  assert.equal((await act("start")).ok, false);
  session = { user: { id: userId, role: "admin", emailVerified: true } };
  assert.equal((await act("start")).ok, false);
  session = { user: { id: userId, role: "user", emailVerified: true } };
  assert.equal((await act("complete")).ok, false);
  assert.equal((await act("completeMilestone", milestone.id)).ok, false);
  assert.equal((await act("checkTask", randomUUID())).ok, false);
  assert.equal((await act("start")).ok, true);
  assert.ok(goal.startedAt);
  assert.equal((await act("start")).ok, false);
  const work = sessions[0];
  work.runningSince = new Date(Date.now() - 10_000);
  assert.equal((await act("pause", work.id)).ok, true);
  const elapsed = work.elapsedMs;
  assert.ok(elapsed >= 10_000);
  assert.equal(work.runningSince, null);
  assert.equal((await act("pause", work.id)).ok, true);
  assert.equal(work.elapsedMs, elapsed);
  assert.equal((await act("start")).ok, false);
  assert.equal((await act("resume", randomUUID())).ok, false);
  assert.equal((await act("resume", work.id)).ok, true);
  assert.equal((await act("checkTask", task.id)).ok, true);
  assert.equal((await act("complete")).ok, false);
  assert.equal((await act("completeMilestone", milestone.id)).ok, true);
  assert.equal((await act("uncheckTask", task.id)).ok, false);
  assert.equal((await act("complete")).ok, true);
  assert.ok(goal.completedAt);
  assert.ok(work.endedAt);
  assert.equal(work.runningSince, null);
  assert.equal((await act("start")).ok, false);
  assert.equal((await act("deleteTask", task.id)).ok, false);
  assert.equal((await act("archive")).ok, true);
  assert.equal((await act("restore")).ok, true);
  assert.ok(goal.completedAt);
  assert.ok(task.completedAt);
  assert.ok(locks > 0);
});

test("migration enforces one open session per user and cascades goal deletion", async () => {
  const db = new PGlite();
  const user = randomUUID(), goal = randomUUID(), other = randomUUID(), milestone = randomUUID();
  try {
    await db.exec('CREATE TABLE "user" (id UUID PRIMARY KEY)');
    await db.exec(readFileSync(new URL("../prisma/migrations/20261008000000_add_goals/migration.sql", import.meta.url), "utf8"));
    await db.query('INSERT INTO "user" VALUES ($1)', [user]);
    for (const id of [goal, other]) await db.query('INSERT INTO goal (id, "userId", title, description, "startDate", "updatedAt") VALUES ($1, $2, \'Goal\', \'Description\', \'2026-10-08\', NOW())', [id, user]);
    const insertSession = (id, goalId, running) => db.query('INSERT INTO goal_work_session (id, "goalId", "userId", "runningSince") VALUES ($1, $2, $3, $4)', [id, goalId, user, running]);
    const first = randomUUID();
    await insertSession(first, goal, null);
    await assert.rejects(insertSession(randomUUID(), other, new Date()), /unique/);
    await db.query('UPDATE goal_work_session SET "endedAt" = NOW() WHERE id = $1', [first]);
    await insertSession(randomUUID(), goal, new Date());
    await db.query('INSERT INTO goal_milestone (id, "goalId", title) VALUES ($1, $2, \'Milestone\')', [milestone, goal]);
    await db.query('INSERT INTO goal_task (id, "milestoneId", title) VALUES ($1, $2, \'Task\')', [randomUUID(), milestone]);
    await db.query('DELETE FROM goal WHERE id = $1', [goal]);
    for (const table of ["goal_milestone", "goal_task", "goal_work_session"]) assert.equal((await db.query(`SELECT * FROM ${table}`)).rows.length, 0);
    assert.equal((await db.query('SELECT * FROM goal')).rows.length, 1);
  } finally { await db.close(); }
});

test("goal creation, editing, stopping, and archiving preserve the intended lifecycle", async () => {
  const userId = randomUUID();
  let goal;
  const sessions = [];
  const prisma = {
    async $queryRaw() {},
    async $transaction(callback) { return callback(prisma); },
    goal: {
      async create({ data }) { goal = { id: randomUUID(), milestones: [], startedAt: null, completedAt: null, archivedAt: null, ...data }; },
      async findFirst({ where }) { return goal?.id === where.id && goal.userId === where.userId ? goal : null; },
      async update({ data }) { Object.assign(goal, data); },
      async delete() { goal = null; },
    },
    goalWorkSession: {
      async findFirst() { return sessions.find((work) => !work.endedAt) ?? null; },
      async create({ data }) { sessions.push({ id: randomUUID(), elapsedMs: 0, endedAt: null, ...data }); },
      async update({ where, data }) { Object.assign(sessions.find((work) => work.id === where.id), data); },
    },
  };
  const { mutateGoal } = typescriptLoader({
    "@/db/prisma": { prisma },
    "@/lib/auth": { auth: { api: { getSession: async () => ({ user: { id: userId, role: "user", emailVerified: true } }) } } },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath() {} },
  })("lib/actions/goals.ts");
  const act = (operation, extra = {}) => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ operation, ...(goal ? { goalId: goal.id } : {}), ...extra })) form.set(key, value);
    return mutateGoal(form);
  };
  const details = { title: " Learn TypeScript ", description: "Build useful software", startDate: "2099-01-01", targetDate: "" };
  assert.equal((await act("create", { ...details, description: " " })).ok, false);
  assert.equal(goal, undefined);
  assert.equal((await act("create", details)).ok, true);
  assert.equal(goal.title, "Learn TypeScript");
  assert.equal(goal.targetDate, null);
  assert.equal(goal.userId, userId);
  assert.equal((await act("start")).ok, false);
  assert.equal((await act("edit", { ...details, startDate: "2020-01-01", targetDate: "2030-01-01" })).ok, true);
  assert.equal(goal.targetDate.toISOString().slice(0, 10), "2030-01-01");
  assert.equal((await act("start")).ok, true);
  assert.equal((await act("edit", details)).ok, false);
  sessions[0].runningSince = new Date(Date.now() - 5000);
  assert.equal((await act("stop", { itemId: sessions[0].id })).ok, true);
  assert.ok(sessions[0].endedAt);
  assert.ok(sessions[0].elapsedMs >= 5000);
  assert.equal((await act("start")).ok, true);
  // A stale stop from an older session must not stop the new one.
  assert.equal((await act("stop", { itemId: sessions[0].id })).ok, false);
  assert.equal(sessions[1].endedAt, null);
  assert.equal((await act("archive")).ok, true);
  assert.ok(goal.archivedAt);
  assert.ok(sessions[1].endedAt);
  assert.equal((await act("start")).ok, false);
  assert.equal((await act("restore")).ok, true);
  assert.equal(goal.archivedAt, null);
  assert.equal(sessions.length, 2);
  assert.equal((await act("delete")).ok, true);
  assert.equal(goal, null);
});

test("focus time groups sessions by Manila year and paces the yearly goal", () => {
  // 00:30 on Jan 1 in Manila is still Dec 31 in UTC.
  assert.equal(focusYear(new Date("2025-12-31T16:30:00Z")), 2026);
  assert.equal(focusYear("2025-12-31T15:59:00Z"), 2025);
  const now = Date.parse("2026-07-02T04:00:00Z");
  const years = focusByYear([
    { startedAt: new Date("2025-06-01T00:00:00Z"), elapsedMs: 3_600_000, runningSince: null },
    { startedAt: new Date("2026-03-01T00:00:00Z"), elapsedMs: 7_200_000, runningSince: null },
    { startedAt: new Date("2026-07-02T03:00:00Z"), elapsedMs: 0, runningSince: new Date("2026-07-02T03:00:00Z") },
  ], now);
  assert.deepEqual([...years], [[2025, 3_600_000], [2026, 10_800_000]]);

  // July 2 is day 183 of 365, so 365h is expected to be 183h in, with 183 days left.
  const behind = yearPace({ year: 2026, goalHours: 365, focusedMs: 0, now });
  assert.equal(behind.aheadHours, -183);
  assert.equal(behind.perDayHours, 365 / 183);
  assert.ok(Math.abs(behind.expectedPercent - 183 / 365 * 100) < 1e-9);
  assert.equal(yearPace({ year: 2026, goalHours: 365, focusedMs: 200 * 3_600_000, now }).aheadHours, 17);
  assert.equal(yearPace({ year: 2025, goalHours: 365, focusedMs: 0, now }), null);
  assert.equal(yearPace({ year: 2026, goalHours: 0, focusedMs: 0, now }), null);
  // Leap year: Dec 31 is day 366 of 366, so the full goal is expected and one day remains.
  const leap = yearPace({ year: 2028, goalHours: 366, focusedMs: 0, now: Date.parse("2028-12-31T04:00:00Z") });
  assert.equal(leap.expectedPercent, 100);
  assert.equal(leap.perDayHours, 366);
});

test("focus goal validation accepts whole hours, treats empty as clearing, and rejects impossible targets", () => {
  assert.deepEqual(focusGoalSchema.parse({ year: "2026", hours: "1000" }), { year: 2026, hours: 1000 });
  assert.equal(focusGoalSchema.parse({ year: "2026", hours: "" }).hours, 0);
  for (const hours of ["-1", "1.5", "8785", "abc"]) assert.equal(focusGoalSchema.safeParse({ year: "2026", hours }).success, false);
  assert.equal(focusGoalSchema.safeParse({ year: "1999", hours: "10" }).success, false);
});

test("setting a focus goal upserts the year and zero clears it", async () => {
  const userId = randomUUID();
  const calls = [];
  const prisma = {
    async $queryRaw() {},
    async $transaction(callback) { return callback(prisma); },
    focusYearGoal: {
      async upsert(args) { calls.push(["upsert", args]); },
      async deleteMany(args) { calls.push(["deleteMany", args]); },
    },
  };
  const { mutateGoal } = typescriptLoader({
    "@/db/prisma": { prisma },
    "@/lib/auth": { auth: { api: { getSession: async () => ({ user: { id: userId, role: "user", emailVerified: true } }) } } },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath() {} },
  })("lib/actions/goals.ts");
  const act = (fields) => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ operation: "setFocusGoal", ...fields })) form.set(key, value);
    return mutateGoal(form);
  };
  assert.equal((await act({ year: "2026", hours: "1000" })).ok, true);
  assert.deepEqual(calls.pop(), ["upsert", { where: { userId_year: { userId, year: 2026 } }, create: { userId, year: 2026, hours: 1000 }, update: { hours: 1000 } }]);
  assert.equal((await act({ year: "2026", hours: "0" })).ok, true);
  assert.deepEqual(calls.pop(), ["deleteMany", { where: { userId, year: 2026 } }]);
  assert.equal((await act({ year: "2026", hours: "9000" })).ok, false);
  assert.equal(calls.length, 0);
});

test("focus goal migration keys one target per user and year and cascades user deletion", async () => {
  const db = new PGlite();
  const user = randomUUID();
  try {
    await db.exec('CREATE TABLE "user" (id UUID PRIMARY KEY)');
    await db.exec(readFileSync(new URL("../prisma/migrations/20261210000000_add_focus_year_goal/migration.sql", import.meta.url), "utf8"));
    await db.query('INSERT INTO "user" VALUES ($1)', [user]);
    await db.query('INSERT INTO focus_year_goal ("userId", year, hours) VALUES ($1, 2026, 1000)', [user]);
    await db.query('INSERT INTO focus_year_goal ("userId", year, hours) VALUES ($1, 2027, 1200)', [user]);
    await assert.rejects(db.query('INSERT INTO focus_year_goal ("userId", year, hours) VALUES ($1, 2026, 500)', [user]), /duplicate|unique/);
    await db.query('DELETE FROM "user" WHERE id = $1', [user]);
    assert.equal((await db.query("SELECT * FROM focus_year_goal")).rows.length, 0);
  } finally { await db.close(); }
});

test("the week starts on Monday in Manila time", () => {
  // Thursday Dec 10, 2026 in Manila.
  assert.equal(weekStartKey(Date.parse("2026-12-10T04:00:00Z")), "2026-12-07");
  // Monday 00:30 Manila is still Sunday in UTC, but the week has already turned.
  assert.equal(weekStartKey(Date.parse("2026-12-06T16:30:00Z")), "2026-12-07");
  // Sunday 23:30 Manila belongs to the week before.
  assert.equal(weekStartKey(Date.parse("2026-12-06T15:30:00Z")), "2026-11-30");
});

test("goal status flags idle goals first, then progress trailing the target timeline", () => {
  const now = Date.parse("2026-12-10T04:00:00Z");
  const day = 86_400_000;
  const tasks = (done, total) => [{ completedAt: null, tasks: Array.from({ length: total }, (_, i) => ({ completedAt: i < done ? new Date(now - day) : null })) }];
  const base = { createdAt: new Date(now - 30 * day), startDate: new Date("2026-12-01T00:00:00Z"), targetDate: new Date("2026-12-21T00:00:00Z"), completedAt: null, workSessions: [] };
  // 9 of 20 days elapsed (45%): 5 of 10 tasks is on track, 4 of 10 is behind.
  assert.equal(goalStatus({ ...base, milestones: tasks(5, 10) }, now), "onTrack");
  assert.equal(goalStatus({ ...base, milestones: tasks(4, 10) }, now), "behind");
  assert.equal(goalStatus({ ...base, targetDate: null, milestones: tasks(0, 10) }, now), "idle");
  assert.equal(goalStatus({ ...base, targetDate: null, createdAt: new Date(now - day), milestones: tasks(0, 10) }, now), "onTrack");
  // An open session is activity, even when it started long ago.
  const open = [{ startedAt: new Date(now - 20 * day), endedAt: null, runningSince: null }];
  assert.equal(goalStatus({ ...base, targetDate: null, workSessions: open, milestones: tasks(0, 1) }, now), "onTrack");
  const old = [{ startedAt: new Date(now - 20 * day), endedAt: new Date(now - 19 * day), runningSince: null }];
  assert.equal(goalStatus({ ...base, workSessions: old, milestones: [{ completedAt: null, tasks: [{ completedAt: null }] }] }, now), "idle");
  // A missed target with work left is behind.
  assert.equal(goalStatus({ ...base, targetDate: new Date("2026-12-05T00:00:00Z"), milestones: tasks(9, 10) }, now), "behind");
});
