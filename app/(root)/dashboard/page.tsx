import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { BoardColumn } from "@/components/board/board-column";
import { NewTaskForm } from "@/components/board/new-task-form";
import { auth } from "@/lib/auth";
import { BOARD_COLUMNS } from "@/lib/constants/tasks";
import { getBoard } from "@/lib/tasks";

export const metadata: Metadata = {
  title: "Board",
};

export default async function DashboardPage() {
  // The (root) layout already redirects an anonymous visitor, but this page
  // needs the user id rather than just the guarantee of one.
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const board = await getBoard(session.user.id);
  const total = BOARD_COLUMNS.reduce(
    (count, column) => count + board[column.status].length,
    0
  );

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Board</h1>
        <p className="text-muted-foreground font-mono text-xs">
          {total === 0
            ? "no open tasks"
            : `${total} open ${total === 1 ? "task" : "tasks"}`}
        </p>
      </div>

      <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-relaxed">
        Every move is timestamped and kept. Nothing here overwrites what came
        before it.
      </p>

      <div className="mt-8">
        <NewTaskForm />
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-3 lg:gap-6">
        {BOARD_COLUMNS.map((column) => (
          <BoardColumn
            key={column.status}
            id={column.status.toLowerCase()}
            label={column.label}
            empty={column.empty}
            tasks={board[column.status]}
          />
        ))}
      </div>
    </div>
  );
}
