import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TaskBoard } from "@/components/board/task-board";
import { BoardDayRefresh } from "@/components/board/board-day-refresh";
import { NewTaskForm } from "@/components/board/new-task-form";
import { getSession } from "@/lib/session";
import { BOARD_COLUMNS } from "@/lib/constants/tasks";
import { countOpenTasksForDay, getBoard } from "@/lib/tasks";
import { boardDayStart, nextBoardDayStart } from "@/lib/board-day";

export const metadata: Metadata = {
  title: "Board",
};

export default async function DashboardPage() {
  // The (root) layout already redirects an anonymous visitor, but this page
  // needs the user id rather than just the guarantee of one.
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const now = new Date();
  // Independent queries: run together so the greeting adds no extra wait.
  const [board, tomorrowCount] = await Promise.all([
    getBoard(session.user.id, now),
    countOpenTasksForDay(session.user.id, nextBoardDayStart(now)),
  ]);
  const tasks = BOARD_COLUMNS.flatMap((column) => board[column.status]);
  const total = tasks.length;
  const scheduled = tasks.filter((task) => task.schedule).length;

  return (
    <div className="mx-auto max-w-[90rem]">
      <BoardDayRefresh renderedDay={boardDayStart(now).getTime()} />
      <TaskBoard
        board={board}
        greeting={{ firstName: session.user.firstName, serverNow: now.getTime(), tomorrowCount }}
      >
        <div className="flex items-start justify-between gap-6">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">
              Kanban Board
            </h2>
            <p className="text-muted-foreground mt-1 font-mono text-xs">
              {total === 0
                ? "no tasks for today"
                : `${total} ${total === 1 ? "task" : "tasks"} today`}
              {scheduled > 0 ? ` · ${scheduled} from Schedule` : ""}
            </p>
          </div>
          <NewTaskForm />
        </div>
      </TaskBoard>
    </div>
  );
}
