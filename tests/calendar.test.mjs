import assert from "node:assert/strict";
import test from "node:test";

import {
  calendarCells, calendarDayKey, calendarMonth, calendarMonthRange,
  groupCalendarTasks, shiftMonth,
} from "../lib/calendar.ts";

test("completion dates and month boundaries use Philippine time", () => {
  assert.equal(calendarDayKey(new Date("2026-08-31T15:59:59.999Z")), "2026-08-31");
  assert.equal(calendarDayKey(new Date("2026-08-31T16:00:00.000Z")), "2026-09-01");
  const { start, end } = calendarMonthRange("2026-09");
  assert.equal(start.toISOString(), "2026-08-31T16:00:00.000Z");
  assert.equal(end.toISOString(), "2026-09-30T16:00:00.000Z");
  assert.equal(calendarMonthRange("2026-12").end.toISOString(), "2026-12-31T16:00:00.000Z");
});

test("month navigation rolls over years and invalid input falls back safely", () => {
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  const now = new Date("2026-08-31T16:00:00Z");
  for (const input of [undefined, ["2025-01"], "2026-13", "2026-00", "2026-2", "invalid", "0000-01"]) {
    assert.equal(calendarMonth(input, now), "2026-09");
  }
  assert.equal(calendarMonth("2025-02", now), "2025-02");
});

test("Monday-first grids handle leap years and six-week months", () => {
  const reference = calendarCells("2025-09");
  assert.equal(reference[0], "2025-09-01");
  assert.equal(reference.length, 35);
  const leap = calendarCells("2024-02");
  assert.equal(leap[3], "2024-02-01");
  assert.equal(leap.filter(Boolean).length, 29);
  assert.ok(leap.includes("2024-02-29"));
  const sixWeeks = calendarCells("2026-03");
  assert.equal(sixWeeks.length, 42);
  assert.equal(sixWeeks[6], "2026-03-01");
  assert.equal(sixWeeks.filter(Boolean).length, 31);
  assert.equal(calendarCells("2027-02").length, 28);
});

test("history counts each task once per day while retaining later recompletions", () => {
  const entry = (id, completedAt) => ({ id, title: id, notes: null, completedAt });
  const days = groupCalendarTasks([
    entry("a", "2026-09-13T02:00:00.000Z"),
    entry("a", "2026-09-13T05:00:00.000Z"),
    entry("a", "2026-09-13T16:00:00.000Z"),
    entry("b", "2026-09-13T06:00:00.000Z"),
  ]);
  assert.deepEqual(days["2026-09-13"].map((task) => task.id), ["b", "a"]);
  assert.equal(days["2026-09-13"][1].completedAt, "2026-09-13T05:00:00.000Z");
  assert.equal(days["2026-09-14"][0].id, "a");
  assert.deepEqual(groupCalendarTasks([]), {});
});
