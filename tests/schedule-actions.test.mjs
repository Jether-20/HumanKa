import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

function form(values) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

test("schedule/board status action enforces ownership, records transitions, and preserves completion history", async () => {
  const userId = randomUUID();
  let session = { user: { id: userId, role: "user", emailVerified: true } };
  const task = {
    id: randomUUID(), userId, status: "TODO", archivedAt: null, position: 0,
    startDate: new Date("2099-09-24"), dueDate: new Date("2099-09-26"),
    updatedAt: new Date(), completedAt: null,
  };
  const events = [];
  const invalidated = new Set();
  let conflict = false;
  let expirySweeps = 0;
  const prisma = {
    goalWorkSession: { async findFirst() { return null; } },
    task: {
      async findFirst({ where }) {
        if (where.id && where.id !== task.id) return null;
        if (where.userId !== task.userId) return null;
        return { ...task };
      },
      async updateMany({ data, where }) {
        if (conflict || where.status !== task.status || where.userId !== task.userId) return { count: 0 };
        Object.assign(task, data);
        return { count: 1 };
      },
    },
    taskEvent: { async createMany({ data }) { events.push(...data); } },
    async $transaction(callback) { return callback(prisma); },
  };
  const { moveTask } = typescriptLoader({
    "@/db/prisma": { prisma },
    "@/lib/auth": { auth: { api: { getSession: async () => session } } },
    "@/lib/task-expiry": { expireTasks: async () => { expirySweeps += 1; return 0; } },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath: (path) => invalidated.add(path) },
  })("lib/actions/tasks.ts");

  assert.equal((await moveTask(form({ id: task.id, status: "MISSED" }))).ok, false);
  session = null;
  assert.equal((await moveTask(form({ id: task.id, status: "IN_PROGRESS" }))).ok, false);
  session = { user: { id: randomUUID(), role: "user", emailVerified: true } };
  assert.equal((await moveTask(form({ id: task.id, status: "IN_PROGRESS" }))).ok, false);
  assert.equal(events.length, 0);
  session = { user: { id: userId, role: "user", emailVerified: true } };

  assert.equal((await moveTask(form({ id: task.id, status: "IN_PROGRESS" }))).ok, true);
  assert.equal(task.status, "IN_PROGRESS");
  assert.equal((await moveTask(form({ id: task.id, status: "IN_PROGRESS" }))).ok, true);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].payload, { from: "TODO", to: "IN_PROGRESS" });
  assert.equal((await moveTask(form({ id: task.id, status: "COMPLETED" }))).ok, true);
  assert.ok(task.completedAt instanceof Date);
  assert.equal((await moveTask(form({ id: task.id, status: "TODO" }))).ok, true);
  assert.equal(task.completedAt, null);
  assert.equal(events.length, 3);
  assert.deepEqual([...invalidated].sort(), ["/dashboard", "/user/schedule", "/user/schedule/plan"]);

  conflict = true;
  assert.equal((await moveTask(form({ id: task.id, status: "COMPLETED" }))).ok, false);
  assert.equal(events.length, 3);
  conflict = false;
  task.dueDate = new Date("2020-01-01");
  assert.equal((await moveTask(form({ id: task.id, status: "COMPLETED" }))).ok, false);
  assert.equal(events.length, 3);
  assert.equal(expirySweeps, 0, "moves reject expired dates without a redundant full-user sweep");
});

test("creating a schedule creates its linked task and initial history atomically", async () => {
  const userId = randomUUID();
  const writes = [];
  const { createSchedule } = typescriptLoader({
    "@/lib/task-expiry": { expireTasks: async () => 0 },
    "@/db/prisma": { prisma: { schedule: { create: async (write) => { writes.push(write); } } } },
    "@/lib/auth": { auth: { api: { getSession: async () => ({ user: { id: userId, role: "user", emailVerified: true } }) } } },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath() {} },
  })("lib/actions/schedules.ts");
  const result = await createSchedule(form({ title: "Planned work", notes: "", date: "2099-09-24", endDate: "2099-09-26", time: "10:50", endTime: "12:00", priority: "HIGH", status: "COMPLETED" }));
  assert.equal(result.ok, true);
  assert.equal(writes.length, 1);
  const task = writes[0].data.task.create;
  assert.equal(task.userId, userId);
  assert.equal(task.startDate.toISOString(), "2099-09-24T00:00:00.000Z");
  assert.equal(task.dueDate.toISOString(), "2099-09-26T00:00:00.000Z");
  assert.equal(writes[0].data.endTime, "12:00");
  assert.equal(task.status, "COMPLETED");
  assert.ok(task.completedAt instanceof Date);
  assert.equal(task.events.create.at(-1).payload.to, "COMPLETED");
});

function editableSchedule() {
  const userId = randomUUID();
  const task = {
    id: randomUUID(), userId, title: "Original", notes: null, status: "IN_PROGRESS", priority: "MEDIUM",
    startDate: new Date("2099-09-24"), dueDate: new Date("2099-09-26"), dueTime: "10:50",
    archivedAt: null, completedAt: null, updatedAt: new Date(),
  };
  const schedule = { id: randomUUID(), userId, date: task.startDate, time: task.dueTime, endTime: "12:00", title: task.title, notes: null, priority: task.priority, task };
  const events = [];
  let caller = { user: { id: userId, role: "user", emailVerified: true } };
  let conflict = false;
  const prisma = {
    schedule: {
      async findFirst({ where }) {
        assert.equal(where.task.userId, where.userId);
        assert.equal(where.task.archivedAt, null);
        return where.id === schedule.id && where.userId === userId && !task.archivedAt ? structuredClone(schedule) : null;
      },
      async update({ data }) { Object.assign(schedule, data); },
    },
    task: { async updateMany({ where, data }) {
      assert.equal(where.userId, userId);
      if (conflict || task.archivedAt || where.status !== task.status) return { count: 0 };
      Object.assign(task, data);
      return { count: 1 };
    } },
    taskEvent: {
      async createMany({ data }) { events.push(...data); },
      async create({ data }) { events.push(data); },
    },
    goalWorkSession: { async findFirst() { return null; } },
    timeBox: { async update({ data }) { Object.assign(task.timeBox, data); } },
    async $transaction(callback) { return callback(prisma); },
  };
  const actions = typescriptLoader({
    "@/db/prisma": { prisma },
    "@/lib/auth": { auth: { api: { getSession: async () => caller } } },
    "@/lib/task-expiry": { expireTasks: async () => 0 },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath() {} },
  })("lib/actions/schedules.ts");
  const values = { id: schedule.id, title: "Original", notes: "", date: "2099-09-24", endDate: "2099-09-26", time: "10:50", endTime: "12:00", priority: "MEDIUM", status: "IN_PROGRESS" };
  return { actions, task, schedule, events, values, setCaller(value) { caller = value; }, setConflict() { conflict = true; } };
}

test("editing synchronizes every schedule field with its board task and logs changes", async () => {
  const f = editableSchedule();
  const values = { ...f.values, title: "Updated", notes: "Details", date: "2099-09-25", endDate: "2099-09-28", time: "11:17", priority: "HIGH", status: "COMPLETED" };
  assert.equal((await f.actions.updateSchedule(form(values))).ok, true);
  for (const field of ["title", "notes", "priority"]) assert.equal(f.schedule[field], f.task[field]);
  assert.equal(f.schedule.date.getTime(), f.task.startDate.getTime());
  assert.equal(f.schedule.time, f.task.dueTime);
  assert.equal(f.task.dueDate.toISOString().slice(0, 10), values.endDate);
  assert.equal(f.task.status, "COMPLETED");
  const completedAt = f.task.completedAt;
  assert.ok(completedAt instanceof Date);
  assert.deepEqual(f.events.map((event) => event.type).sort(), ["RENAMED", "NOTES_CHANGED", "DUE_DATE_CHANGED", "DUE_TIME_CHANGED", "PRIORITY_CHANGED", "MOVED"].sort());
  // Once completed, the schedule is read-only: further edits are rejected unchanged.
  assert.equal((await f.actions.updateSchedule(form({ ...values, title: "Renamed completed schedule" }))).ok, false);
  assert.equal((await f.actions.updateSchedule(form({ ...values, status: "TODO" }))).ok, false);
  assert.equal(f.task.title, "Updated");
  assert.equal(f.task.status, "COMPLETED");
  assert.equal(f.events.length, 6);
  assert.equal(f.task.completedAt.getTime(), completedAt.getTime());
});

test("schedule edits reject expired schedules, manual MISSED, and concurrent changes", async () => {
  const f = editableSchedule();
  assert.equal((await f.actions.updateSchedule(form({ ...f.values, status: "MISSED" }))).ok, false);
  f.task.status = "MISSED";
  assert.equal((await f.actions.updateSchedule(form(f.values))).ok, false);
  f.task.status = "IN_PROGRESS";
  f.task.dueDate = new Date("2020-01-01");
  assert.equal((await f.actions.updateSchedule(form(f.values))).ok, false);
  f.task.dueDate = new Date("2099-09-26");
  f.setConflict();
  assert.equal((await f.actions.updateSchedule(form({ ...f.values, title: "Conflict" }))).ok, false);
  assert.equal(f.schedule.title, "Original");
  assert.equal(f.events.length, 0);
});

test("editing only the end time persists it and records the old/new time range", async () => {
  const f = editableSchedule();
  assert.equal((await f.actions.updateSchedule(form({ ...f.values, endTime: "13:15" }))).ok, true);
  assert.equal(f.schedule.endTime, "13:15");
  assert.equal(f.task.dueTime, "10:50");
  assert.equal(f.events.length, 1);
  assert.equal(f.events[0].type, "DUE_TIME_CHANGED");
  assert.deepEqual(f.events[0].payload, { from: "10:50", to: "10:50", fromEndTime: "12:00", toEndTime: "13:15" });
});

test("ongoing schedules retain their original past start date when edited", async () => {
  const f = editableSchedule();
  f.schedule.date = f.task.startDate = new Date("2020-01-01");
  assert.equal((await f.actions.updateSchedule(form({ ...f.values, date: "2020-01-01", title: "Still ongoing" }))).ok, true);
  assert.equal((await f.actions.updateSchedule(form({ ...f.values, date: "2020-01-02" }))).ok, false);
});

test("schedule edit/delete require a user session and ownership", async () => {
  const f = editableSchedule();
  for (const caller of [null, { user: { id: f.task.userId, role: "admin", emailVerified: true } }, { user: { id: randomUUID(), role: "user", emailVerified: true } }]) {
    f.setCaller(caller);
    assert.equal((await f.actions.updateSchedule(form(f.values))).ok, false);
    assert.equal((await f.actions.deleteSchedule(form({ id: f.schedule.id }))).ok, false);
  }
  assert.equal(f.events.length, 0);
  assert.equal(f.task.archivedAt, null);
});

test("deleting archives the linked task once while retaining completion and schedule history", async () => {
  const f = editableSchedule();
  f.task.status = "COMPLETED";
  const completedAt = f.task.completedAt = new Date();
  assert.equal((await f.actions.deleteSchedule(form({ id: f.schedule.id }))).ok, true);
  assert.ok(f.task.archivedAt instanceof Date);
  assert.equal(f.task.completedAt, completedAt);
  assert.equal(f.schedule.title, "Original");
  assert.equal(f.events.length, 1);
  assert.equal(f.events[0].type, "ARCHIVED");
  assert.deepEqual(f.events[0].payload, { status: "COMPLETED" });
  assert.equal((await f.actions.deleteSchedule(form({ id: f.schedule.id }))).ok, false);
  assert.equal(f.events.length, 1);
});

test("rescheduling moves a time box's plan only until the box starts", async () => {
  const f = editableSchedule();
  f.task.timeBox = { id: randomUUID(), date: new Date("2099-09-24"), plannedStart: "10:50", plannedEnd: "12:00", estimateMinutes: 45 };
  f.task.status = "TODO";
  assert.equal((await f.actions.updateSchedule(form({ ...f.values, time: "11:50", endTime: "13:00", status: "TODO" }))).ok, true);
  assert.equal(f.task.timeBox.estimateMinutes, 45, "moving a box keeps its guess");
  assert.equal((await f.actions.updateSchedule(form({ ...f.values, time: "13:00", endTime: "14:00", status: "TODO" }))).ok, true);
  assert.deepEqual([f.task.timeBox.plannedStart, f.task.timeBox.plannedEnd], ["13:00", "14:00"]);
  assert.equal(f.task.timeBox.estimateMinutes, null, "a new length replaces the guess");
  f.task.status = "IN_PROGRESS";
  assert.equal((await f.actions.updateSchedule(form({ ...f.values, time: "15:00", endTime: "16:00" }))).ok, true);
  assert.equal(f.schedule.time, "15:00");
  assert.deepEqual([f.task.timeBox.plannedStart, f.task.timeBox.plannedEnd], ["13:00", "14:00"]);
});
