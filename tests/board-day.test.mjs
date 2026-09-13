import assert from "node:assert/strict";
import test from "node:test";

import { boardDayStart, nextBoardDayStart } from "../lib/board-day.ts";

test("Completed cutoff advances exactly at Philippine midnight", () => {
  const before = new Date("2026-09-13T15:59:59.999Z");
  const midnight = new Date("2026-09-13T16:00:00.000Z");
  assert.equal(boardDayStart(before).toISOString(), "2026-09-12T16:00:00.000Z");
  assert.equal(boardDayStart(midnight).toISOString(), midnight.toISOString());
  assert.equal(nextBoardDayStart(before).getTime() - before.getTime(), 1);
  assert.equal(nextBoardDayStart(midnight).toISOString(), "2026-09-14T16:00:00.000Z");
  // A task completed just before midnight is excluded; one at midnight stays.
  assert.ok(before < boardDayStart(midnight));
  assert.ok(midnight >= boardDayStart(midnight));
});

test("Cutoff handles year rollover and waking several days later", () => {
  const before = new Date("2026-12-31T15:59:59.999Z");
  assert.equal(nextBoardDayStart(before).toISOString(), "2026-12-31T16:00:00.000Z");
  const resumed = new Date("2027-01-03T02:00:00.000Z");
  assert.equal(boardDayStart(resumed).toISOString(), "2027-01-02T16:00:00.000Z");
  assert.ok(boardDayStart(resumed) > boardDayStart(before));
});
