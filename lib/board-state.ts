import type { Board } from "@/lib/tasks";

export type BoardMove = { id: string; status: keyof Board; now: Date };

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
  const priority = { HIGH: 3, MEDIUM: 2, LOW: 1 };
  return {
    ...board,
    [source]: board[source].filter((item) => item.id !== task.id),
    [move.status]: [...board[move.status], moved].sort((a, b) =>
      priority[b.priority] - priority[a.priority] || a.position - b.position ||
      a.createdAt.getTime() - b.createdAt.getTime()
    ),
  };
}
