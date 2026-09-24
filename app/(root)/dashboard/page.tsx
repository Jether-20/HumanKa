import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { BoardColumn } from "@/components/board/board-column";
import { BoardDayRefresh } from "@/components/board/board-day-refresh";
import { NewTaskForm } from "@/components/board/new-task-form";
import { auth } from "@/lib/auth";
import { BOARD_COLUMNS } from "@/lib/constants/tasks";
import { getBoard } from "@/lib/tasks";
import { boardDayStart } from "@/lib/board-day";

export const metadata: Metadata = {
  title: "Board",
};

export default async function DashboardPage() {
  // The (root) layout already redirects an anonymous visitor, but this page
  // needs the user id rather than just the guarantee of one.
  const session = await auth.api.getSession({ headers: await headers() });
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

      <div className="mt-8 grid gap-6 overflow-x-auto pb-4 lg:grid-cols-3">
        {BOARD_COLUMNS.map((column) => (
          <BoardColumn
            key={column.status}
            id={column.status.toLowerCase()}
            status={column.status}
            label={column.label}
            empty={column.empty}
            tasks={board[column.status]}
          />
        ))}
      </div>
    </div>
  );
}
