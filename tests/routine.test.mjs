import assert from "node:assert/strict";
import test from "node:test";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const load = typescriptLoader();
const { routineNow, routineForDay, manilaWeekday, isOvernight } = load("lib/routine.ts");
const { routineTimeLabel } = load("lib/schedule-calendar.ts");
const { createRoutineItemSchema } = load("lib/routine-validation.ts");

/** 2026-12-14 is a Monday; 2026-12-19 a Saturday. Times are Manila wall-clock. */
const at = (date, time) => new Date(`${date}T${time}:00+08:00`);
const WEEKDAYS = [1, 2, 3, 4, 5];
const block = (id, startTime, endTime, days = WEEKDAYS) => ({ id, title: id, startTime, endTime, days });

const routine = [
  block("work", "08:00", "17:00"),
  block("wake", "06:00", "06:30"),
  block("sleep", "22:00", "06:00", [0, 1, 2, 3, 4, 5, 6]),
  block("brunch", "10:00", "11:00", [6, 0]),
];

test("weekday follows Manila, not UTC", () => {
  // 07:30 Monday in Manila is still Sunday in UTC.
  assert.equal(manilaWeekday(at("2026-12-14", "07:30")), 1);
  assert.equal(manilaWeekday(at("2026-12-19", "23:59")), 6);
});

test("weekdays and weekends keep separate routines, sorted by start", () => {
  assert.deepEqual(routineForDay(routine, 1).map((item) => item.id), ["wake", "work", "sleep"]);
  assert.deepEqual(routineForDay(routine, 6).map((item) => item.id), ["brunch", "sleep"]);
});

test("current block and next block during the day", () => {
  const result = routineNow(routine, at("2026-12-14", "09:15"));
  assert.equal(result.current.id, "work");
  assert.deepEqual({ id: result.next.block.id, tomorrow: result.next.tomorrow }, { id: "sleep", tomorrow: false });
});

test("gap between blocks has no current block", () => {
  const result = routineNow(routine, at("2026-12-14", "07:00"));
  assert.equal(result.current, null);
  assert.equal(result.next.block.id, "work");
});

test("an end time is exclusive", () => {
  assert.equal(routineNow(routine, at("2026-12-14", "17:00")).current, null);
});

test("last night's overnight block is current until it ends", () => {
  const early = routineNow(routine, at("2026-12-15", "03:00"));
  assert.equal(early.current.id, "sleep");
  assert.equal(early.next.block.id, "wake");
  assert.equal(routineNow(routine, at("2026-12-15", "06:10")).current.id, "wake");
});

test("after the last start, next comes from tomorrow's routine", () => {
  // Friday 23:00: tomorrow is Saturday, whose first block is brunch.
  const result = routineNow(routine, at("2026-12-18", "23:00"));
  assert.equal(result.current.id, "sleep");
  assert.deepEqual({ id: result.next.block.id, tomorrow: result.next.tomorrow }, { id: "brunch", tomorrow: true });
});

test("empty routine yields nothing", () => {
  const result = routineNow([], at("2026-12-14", "09:00"));
  assert.equal(result.current, null);
  assert.equal(result.next, null);
  assert.deepEqual(result.today, []);
});

test("overnight label and detection", () => {
  assert.equal(isOvernight({ startTime: "22:00", endTime: "06:00" }), true);
  assert.equal(isOvernight({ startTime: "08:00", endTime: "17:00" }), false);
  assert.equal(routineTimeLabel({ startTime: "22:00", endTime: "06:00" }), "10:00 PM – 6:00 AM (next day)");
});

test("validation accepts overnight blocks and dedupes days", () => {
  const parsed = createRoutineItemSchema.parse({ title: " Sleep ", startTime: "22:00", endTime: "06:00", days: ["1", "1", "0"] });
  assert.deepEqual(parsed, { title: "Sleep", startTime: "22:00", endTime: "06:00", days: [0, 1] });
});

test("validation rejects no days and zero-length blocks", () => {
  assert.equal(createRoutineItemSchema.safeParse({ title: "x", startTime: "08:00", endTime: "09:00", days: [] }).success, false);
  assert.equal(createRoutineItemSchema.safeParse({ title: "x", startTime: "08:00", endTime: "08:00", days: ["1"] }).success, false);
  assert.equal(createRoutineItemSchema.safeParse({ title: "x", startTime: "08:00", endTime: "09:00", days: ["7"] }).success, false);
});
