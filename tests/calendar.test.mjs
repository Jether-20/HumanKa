import assert from "node:assert/strict";
import test from "node:test";

import { calendarDayKey } from "../lib/calendar.ts";

test("day boundaries use Philippine time", () => {
  assert.equal(calendarDayKey(new Date("2026-08-31T15:59:59.999Z")), "2026-08-31");
  assert.equal(calendarDayKey(new Date("2026-08-31T16:00:00.000Z")), "2026-09-01");
});
