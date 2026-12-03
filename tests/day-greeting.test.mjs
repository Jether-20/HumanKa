import assert from "node:assert/strict";
import test from "node:test";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const { buildDayGreeting, dayPeriod, taskPeriod } = typescriptLoader()("lib/day-greeting.ts");

/** A Manila wall-clock time on 2026-12-03 as a Date. */
const manila = (time) => new Date(`2026-12-03T${time}:00+08:00`);
const task = (id, title, dueTime, status = "TODO") => ({ id, title, dueTime, status });
const day = (done = []) => [
  task("gym", "Gym workout", "09:00"),
  task("thesis", "Finish thesis chapter 2", "10:30"),
  task("sync", "Team sync", "14:00"),
  task("notes", "Review notes", "20:00"),
].map((item) => (done.includes(item.id) ? { ...item, status: "COMPLETED" } : item));
const text = (greeting) => greeting.segments.map((segment) => segment.text).join("");
const subs = (greeting) => greeting.tiles.map((tile) => tile.sub);
const build = (tasks, time, tomorrowCount = 0) =>
  buildDayGreeting({ tasks, now: manila(time), firstName: "Jether", tomorrowCount });

test("periods follow Manila wall-clock boundaries", () => {
  assert.equal(dayPeriod(manila("04:59")), "evening");
  assert.equal(dayPeriod(manila("05:00")), "morning");
  assert.equal(dayPeriod(manila("11:59")), "morning");
  assert.equal(dayPeriod(manila("12:00")), "afternoon");
  assert.equal(dayPeriod(manila("17:59")), "afternoon");
  assert.equal(dayPeriod(manila("18:00")), "evening");
  assert.equal(dayPeriod(manila("00:30")), "evening");
  assert.equal(taskPeriod("03:00"), "morning");
  assert.equal(taskPeriod("12:00"), "afternoon");
  assert.equal(taskPeriod("18:00"), "evening");
});

test("morning greets the whole day and names the first task", () => {
  const greeting = build(day(), "08:12");
  assert.equal(greeting.title, "Good morning, Jether!");
  assert.equal(text(greeting), "You have 4 tasks today — 2 this morning. First up is Gym workout at 9:00 AM — 48 minutes from now.");
  assert.deepEqual(subs(greeting), ["Now", "from 2:00 PM", "from 8:00 PM"]);
  assert.deepEqual(greeting.next, { id: "gym", title: "Gym workout", status: "TODO" });
  assert.equal(greeting.done, 0);
  assert.equal(greeting.total, 4);
});

test("afternoon credits the finished morning", () => {
  const greeting = build(day(["gym", "thesis"]), "13:30");
  assert.equal(text(greeting), "You have 2 tasks today — 1 this afternoon. Next is Team sync at 2:00 PM — 30 minutes from now. Nice work: your morning is done.");
  assert.deepEqual(subs(greeting), ["Done", "Now", "from 8:00 PM"]);
});

test("evening calls out the last task, and late morning work shows as left", () => {
  const greeting = build(day(["gym", "thesis", "sync"]), "19:05");
  assert.equal(text(greeting), "You have 1 task this evening. Next is Review notes at 8:00 PM — 55 minutes from now. That’s the last one — 3 of 4 done today.");
  assert.deepEqual(subs(greeting), ["Done", "Done", "Now"]);
  assert.deepEqual(subs(build(day(["gym"]), "13:30")).slice(0, 1), ["1 left"]);
});

test("all done and empty days have their own messages and no next task", () => {
  const done = build(day(["gym", "thesis", "sync", "notes"]), "21:40", 3);
  assert.equal(text(done), "All 4 tasks are done today. Nothing left on the board — rest well. 3 tasks are scheduled for tomorrow.");
  assert.equal(done.next, null);
  assert.deepEqual(subs(done), ["Done", "Done", "Done"]);
  assert.equal(done.tiles.some((tile) => tile.active), false);
  assert.equal(text(build([task("a", "Solo", "09:00", "COMPLETED")], "21:00", 1)), "All 1 task is done today. Nothing left on the board — rest well. 1 task is scheduled for tomorrow.");

  const empty = build([], "08:05");
  assert.equal(text(empty), "Nothing is scheduled for today. Plan your day in Schedule, or add a task to get started.");
  assert.equal(empty.next, null);
  assert.deepEqual(subs(empty), ["Now", "Free", "Free"]);
});

test("an in-progress task is the next one, and untimed tasks count only in totals", () => {
  const tasks = [task("later", "Later", "15:00"), task("running", "Running", null, "IN_PROGRESS"), task("any", "Anytime", null)];
  const greeting = build(tasks, "10:00");
  assert.deepEqual(greeting.next, { id: "running", title: "Running", status: "IN_PROGRESS" });
  assert.equal(text(greeting), "You have 3 tasks today. You’re working on Running.");
  assert.equal(greeting.anytime, 2);
  assert.deepEqual(greeting.tiles.map((tile) => tile.count), [0, 1, 0]);
});

test("after midnight the whole day is still ahead", () => {
  const greeting = build(day(), "01:00");
  assert.equal(greeting.title, "Good evening, Jether!");
  assert.equal(text(greeting), "You have 4 tasks today. First up is Gym workout at 9:00 AM.");
  assert.deepEqual(subs(greeting), ["from 9:00 AM", "from 2:00 PM", "from 8:00 PM"]);
});
