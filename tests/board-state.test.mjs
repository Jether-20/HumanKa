import assert from "node:assert/strict";
import test from "node:test";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const { moveBoardTask, continueBoardTask, archiveBoardTask } = typescriptLoader()("lib/board-state.ts");
const now = new Date("2026-10-02T06:00:00Z");
const task = (id, status, priority = "HIGH", position = 1) => ({
  id, status, priority, position, createdAt: now, completedAt: null,
  schedule: { id: "schedule", endTime: "14:30" },
});

test("optimistic moves update both columns without changing the rollback source", () => {
  const board = { TODO: [task("moving", "TODO")], IN_PROGRESS: [], COMPLETED: [] };
  const original = structuredClone(board);
  const moved = moveBoardTask(board, { id: "moving", status: "COMPLETED", now });
  assert.equal(moved.TODO.length, 0);
  assert.equal(moved.COMPLETED.length, 1);
  assert.equal(moved.COMPLETED[0].status, "COMPLETED");
  assert.equal(moved.COMPLETED[0].completedAt, now);
  assert.deepEqual(moved.COMPLETED[0].schedule, board.TODO[0].schedule);
  assert.deepEqual(board, original);
  const reopened = moveBoardTask(moved, { id: "moving", status: "IN_PROGRESS", now });
  assert.equal(reopened.COMPLETED.length, 0);
  assert.equal(reopened.IN_PROGRESS[0].completedAt, null);
});

test("moves append within priority order and rebase safely onto server confirmation", () => {
  const board = {
    TODO: [task("moving", "TODO")],
    IN_PROGRESS: [task("high", "IN_PROGRESS"), task("low", "IN_PROGRESS", "LOW", 2)],
    COMPLETED: [],
  };
  const move = { id: "moving", status: "IN_PROGRESS", now };
  const moved = moveBoardTask(board, move);
  assert.deepEqual(moved.IN_PROGRESS.map((item) => item.id), ["high", "moving", "low"]);
  assert.equal(moveBoardTask(moved, move), moved);
  assert.equal(moveBoardTask(board, { ...move, id: "missing" }), board);
  const removedByRefresh = { ...board, TODO: [] };
  assert.equal(moveBoardTask(removedByRefresh, move), removedByRefresh);
});

test("continuing and archiving an unfinished task show at once", () => {
  const board = { TODO: [task("a", "TODO")], IN_PROGRESS: [task("b", "IN_PROGRESS")], COMPLETED: [] };
  const dueDate = new Date("2026-10-03");
  const continued = continueBoardTask(board, { id: "b", dueDate });
  assert.equal(continued.IN_PROGRESS[0].dueDate, dueDate);
  assert.equal(board.IN_PROGRESS[0].dueDate, undefined);
  assert.deepEqual([archiveBoardTask(board, "b").TODO.length, archiveBoardTask(board, "b").IN_PROGRESS.length], [1, 0]);
});
