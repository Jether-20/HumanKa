import type { Board, BoardTask } from "@/lib/tasks";

export type BoardMove = { id: string; status: keyof Board; now: Date };

/** The same kind of projection for a timer action, which keeps the task's position. */
export function timeBoardTask(board: Board, { id, timerTargetMs }: { id: string; timerTargetMs?: number | null }): Board {
  const source = board.TODO.some((task) => task.id === id) ? "TODO" : "IN_PROGRESS";
  const task = board[source].find((item) => item.id === id);
  if (!task) return board;
  const timed = { ...task, status: "IN_PROGRESS" as const, timerTargetMs: timerTargetMs === undefined ? task.timerTargetMs : timerTargetMs };
  return {
    ...board,
    TODO: board.TODO.filter((item) => item.id !== id),
    IN_PROGRESS: sortTasks([...board.IN_PROGRESS.filter((item) => item.id !== id), timed]),
  };
}

/** "Continue today" on an unfinished task. */
export function continueBoardTask(board: Board, { id, dueDate }: { id: string; dueDate: Date }): Board {
  const extend = (tasks: BoardTask[]) => tasks.map((task) => task.id === id ? { ...task, dueDate } : task);
  return { ...board, TODO: extend(board.TODO), IN_PROGRESS: extend(board.IN_PROGRESS) };
}

export function archiveBoardTask(board: Board, id: string): Board {
  const remove = (tasks: BoardTask[]) => tasks.filter((task) => task.id !== id);
  return { ...board, TODO: remove(board.TODO), IN_PROGRESS: remove(board.IN_PROGRESS) };
}

const PRIORITY = { HIGH: 3, MEDIUM: 2, LOW: 1 };

function sortTasks(tasks: BoardTask[]) {
  return tasks.sort((a, b) =>
    PRIORITY[b.priority] - PRIORITY[a.priority] || a.position - b.position ||
    a.createdAt.getTime() - b.createdAt.getTime()
  );
}

/** A temporary projection only; the server board remains the rollback source. */
export function moveBoardTask(board: Board, move: BoardMove): Board {
  const source = (Object.keys(board) as (keyof Board)[]).find((status) =>
    board[status].some((task) => task.id === move.id)
  );
  if (!source || source === move.status) return board;
  const task = board[source].find((task) => task.id === move.id)!;
  const moved = {
    ...task,
    status: move.status,
    position: board[move.status].reduce((max, item) => Math.max(max, item.position), 0) + 1,
    completedAt: move.status === "COMPLETED" ? move.now : null,
  };
  return {
    ...board,
    [source]: board[source].filter((item) => item.id !== task.id),
    [move.status]: sortTasks([...board[move.status], moved]),
  };
}
