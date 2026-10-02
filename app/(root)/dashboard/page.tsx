import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TaskBoard } from "@/components/board/task-board";
import { BoardDayRefresh } from "@/components/board/board-day-refresh";
import { NewTaskForm } from "@/components/board/new-task-form";
import { getSession } from "@/lib/session";
import { BOARD_COLUMNS } from "@/lib/constants/tasks";
import { getBoard } from "@/lib/tasks";
import { boardDayStart } from "@/lib/board-day";

export const metadata: Metadata = {
  title: "Board",
};

export default async function DashboardPage() {
  // The (root) layout already redirects an anonymous visitor, but this page
  // needs the user id rather than just the guarantee of one.
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const now = new Date();
  const board = await getBoard(session.user.id, now);
  const total = BOARD_COLUMNS.reduce(
    (count, column) => count + board[column.status].length,
    0
  );

  return (
    <div className="mx-auto max-w-[90rem]">
      <BoardDayRefresh renderedDay={boardDayStart(now).getTime()} />
      <div className="flex items-start justify-between gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Kanban Board
          </h1>
          <p className="text-muted-foreground mt-1 font-mono text-xs">
            {total === 0
              ? "no tasks for today"
              : `${total} ${total === 1 ? "task" : "tasks"} today`}
          </p>
        </div>
        <NewTaskForm />
      </div>

      <TaskBoard board={board} />
    </div>
  );
}
