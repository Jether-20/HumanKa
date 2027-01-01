import assert from "node:assert/strict";
import test from "node:test";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const load = typescriptLoader();
const { computeTimeBoxInsights, underestimate } = load("lib/time-box-insights.ts");
const { stretchedLength } = load("lib/time-boxing.ts");

const now = new Date("2026-12-20T12:00:00+08:00");
/** A 10:00-11:00 box. `done` is the Manila time it was finished, if it was. */
function box(itemId, day, { done, doneDay = day, timed, pendingMs = 0, status = "MISSED", estimate = null, order = 0 } = {}) {
  const date = `2026-12-${day}`;
  return {
    itemId, date: new Date(date), plannedStart: "10:00", plannedEnd: "11:00",
    estimateMinutes: estimate, createdAt: new Date(order),
    task: done ? { status: "COMPLETED", completedAt: new Date(`2026-12-${doneDay}T${done}:00+08:00`) } : { status, completedAt: null },
    workSessions: timed === undefined ? [] : [{ elapsedMs: timed * 60_000, pendingMs }],
  };
}
function measure(boxes) {
  const [consistency, overruns, procrastination, accuracy] = computeTimeBoxInsights(boxes, now);
  return { consistency, overruns, procrastination, accuracy };
}

test("without enough data each measure says what it still needs", () => {
  for (const insight of computeTimeBoxInsights([], now)) {
    assert.equal(insight.ready, false);
    assert.match(insight.needs, /^needs 5 .* — you have 0$/);
  }
});

test("consistency counts fully finished past days and ignores today", () => {
  const { consistency } = measure([
    box("a", "10", { done: "10:30" }), box("b", "10", { done: "15:00" }),
    box("c", "11", { done: "10:30" }), box("d", "11"),
    // Removed, then planned again and finished the same day.
    box("e", "12", { status: "TODO" }), box("e", "12", { done: "16:00" }),
    // Finished after midnight, so not on the day it was planned.
    box("f", "13", { done: "00:30", doneDay: "14" }), box("g", "14", { done: "10:30" }),
    box("h", "20", { status: "TODO" }),
  ]);
  assert.equal(consistency.value, "3 / 5");
  assert.equal(consistency.viz.percent, 60);
});

test("overruns use verified timed boxes and the median excess", () => {
  const finished = (id, timed, extra) => box(id, "10", { done: "10:30", timed, ...extra });
  const timed = [finished("a", 60), finished("b", 45), finished("c", 70), finished("d", 80), finished("e", 120)];
  const { overruns } = measure([...timed, finished("untimed"), finished("unverified", 200, { pendingMs: 1 }), box("missed", "10", { timed: 300 })]);
  assert.equal(overruns.value, "3 / 5");
  assert.match(overruns.sentence, /typically by 20m/);
  // Seconds past the plan round to the same "right on time" the box shows.
  const { overruns: none } = measure(timed.map((entry) => ({ ...entry, workSessions: [{ elapsedMs: 60.4 * 60_000, pendingMs: 0 }] })));
  assert.equal(none.value, "0 / 5");
  assert.match(none.sentence, /^None/);
});

test("procrastination counts late and moved tasks once each", () => {
  const { procrastination } = measure([
    box("on-time", "10", { done: "11:00" }), box("early", "10", { done: "09:00" }), box("also", "10", { done: "10:10" }),
    box("late", "10", { done: "11:01" }),
    // Both late and moved, finished inside its second box.
    box("moved", "10"), box("moved", "12", { done: "10:30" }),
    box("still-open", "10"), box("still-open", "11"),
    // Missed once and never planned again: not finished or moved, so not judged.
    box("once", "10"),
  ]);
  assert.equal(procrastination.value, "50%");
  assert.match(procrastination.sentence, /Of 6 planned tasks, 2 were finished after their first planned time and 2 tasks were planned/);
});

test("planning accuracy learns from recent guesses and ignores small misses", () => {
  const timed = (count, minutes, extra = {}) => Array.from({ length: count }, (_, index) =>
    box(`${minutes}-${index}`, "10", { done: "10:30", timed: minutes, order: index, ...extra }));
  assert.equal(underestimate(timed(4, 90)), null, "too few boxes");
  assert.deepEqual(underestimate(timed(5, 90)), { count: 5, factor: 1.5 });
  assert.equal(underestimate(timed(5, 65)), null, "close enough");
  assert.equal(underestimate(timed(5, 30)), null, "never suggests shorter boxes");
  // Boxes stretched to 60 minutes from a 40-minute guess still count as underestimates.
  assert.equal(underestimate(timed(5, 60, { estimate: 40 })).factor, 1.5);
  // Twenty newer accurate boxes outweigh an old habit.
  assert.equal(underestimate([...timed(30, 120), ...timed(20, 60).map((entry) => ({ ...entry, createdAt: new Date(1000) }))]), null);
  assert.equal(measure(timed(5, 90)).accuracy.value, "1.5×");
});

test("a stretched length rounds up to five minutes within the box limit", () => {
  assert.equal(stretchedLength(60, 1.5), 90);
  assert.equal(stretchedLength(50, 1.1), 55);
  assert.equal(stretchedLength(60, 1.1), 70);
  assert.equal(stretchedLength(700, 2), 720);
});
