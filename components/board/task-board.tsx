"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { BoardColumn } from "@/components/board/board-column";
import { DayGreeting } from "@/components/board/day-greeting";
import type { TaskStatus } from "@/generated/prisma/enums";
import { moveTask } from "@/lib/actions/tasks";
import { moveBoardTask } from "@/lib/board-state";
import { BOARD_COLUMNS } from "@/lib/constants/tasks";
import type { Board } from "@/lib/tasks";

/**
 * The greeting renders here, not in the page, so it reads the same optimistic
 * board as the columns and its Start button shares the move pipeline.
 */
export function TaskBoard({
  board,
  greeting,
  children,
}: {
  board: Board;
  greeting: { firstName: string; serverNow: number; tomorrowCount: number };
  /** The board heading, placed between the greeting and the columns. */
  children: React.ReactNode;
}) {
  const [optimisticBoard, moveOptimistically] = useOptimistic(board, moveBoardTask);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);

  function onMove(id: string, status: TaskStatus) {
    if (pending || saving.current || status === "MISSED") return;
    if (!Object.values(board).some((tasks) => tasks.some((task) => task.id === id && task.status !== status))) return;
    saving.current = true;
    setError(null);
    startTransition(async () => {
      moveOptimistically({ id, status, now: new Date() });
      const data = new FormData();
      data.set("id", id);
      data.set("status", status);
      try {
        const result = await moveTask(data);
        if (!result.ok) setError(result.error);
      } catch {
        setError("Could not move that task. Please try again.");
      } finally {
        saving.current = false;
      }
      // React removes the optimistic move when the action settles. Success
      // supplies the revalidated server board; failure restores the old board.
    });
  }

  return (
    <div>
      <DayGreeting board={optimisticBoard} {...greeting} pending={pending} onMove={onMove} />
      <div className="mt-9">{children}</div>
      <p role="status" className="text-muted-foreground mt-4 min-h-5 text-xs">
        {pending ? "Saving move…" : ""}
      </p>
      {error ? <p role="alert" className="text-destructive text-sm">{error}</p> : null}
      <div className="grid gap-6 overflow-x-auto pb-4 lg:grid-cols-3" aria-busy={pending}>
        {BOARD_COLUMNS.map((column) => (
          <BoardColumn key={column.status} id={column.status.toLowerCase()}
            {...column} tasks={optimisticBoard[column.status]} pending={pending} onMove={onMove} />
        ))}
      </div>
    </div>
  );
}
