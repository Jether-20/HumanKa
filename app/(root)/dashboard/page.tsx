import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Archive } from "lucide-react";

import { TaskBoard } from "@/components/board/task-board";
import { BoardDayRefresh } from "@/components/board/board-day-refresh";
import { NewTaskForm } from "@/components/board/new-task-form";
import { RoutineNow } from "@/components/board/routine-now";
import { Button } from "@/components/ui/button";
import { prisma } from "@/db/prisma";
import { getSession } from "@/lib/session";
import { BOARD_COLUMNS } from "@/lib/constants/tasks";
import { countOpenTasksForDay, getBoard, getBoardSessions } from "@/lib/tasks";
import { calendarDayKey } from "@/lib/calendar";
import { dueDateInputValue } from "@/lib/task-format";
import { isUnfinished } from "@/lib/task-lifecycle";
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
  const [board, tomorrowCount, routine, sessions] = await Promise.all([
    getBoard(session.user.id, now),
    countOpenTasksForDay(session.user.id, nextBoardDayStart(now)),
    // The whole routine is a handful of rows; the card picks today's blocks
    // on the client so it stays right across midnight without a refetch.
    prisma.routineItem.findMany({
      where: { userId: session.user.id },
      select: { id: true, title: true, startTime: true, endTime: true, days: true },
    }),
    getBoardSessions(session.user.id, now),
  ]);
  const tasks = BOARD_COLUMNS.flatMap((column) => board[column.status]);
  const total = tasks.length;
  const unfinished = tasks.filter((task) => isUnfinished(task.status, dueDateInputValue(task.dueDate ?? task.startDate), calendarDayKey(now))).length;
  const scheduled = tasks.filter((task) => task.schedule).length;

  return (
    <div className="mx-auto max-w-[90rem]">
      <BoardDayRefresh renderedDay={boardDayStart(now).getTime()} />
      <TaskBoard
        board={board}
        sessions={sessions}
        greeting={{ firstName: session.user.firstName, serverNow: now.getTime(), tomorrowCount }}
      >
        <RoutineNow items={routine} serverNow={now.getTime()} />
        <div className="mt-9 flex items-start justify-between gap-6">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">
              Kanban Board
            </h2>
            <p className="text-muted-foreground mt-1 font-mono text-xs">
              {total === 0
                ? "no tasks for today"
                : `${total} ${total === 1 ? "task" : "tasks"} today`}
              {unfinished > 0 ? ` · ${unfinished} unfinished from earlier` : ""}
              {scheduled > 0 ? ` · ${scheduled} from Schedule` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-start gap-2">
            {/* Icon only on phones, where the heading needs the room. */}
            <Button asChild variant="outline" className="max-sm:size-9 max-sm:px-0">
              <Link href="/user/archive" aria-label="Archive" title="Archive">
                <Archive aria-hidden />
                <span className="max-sm:hidden">Archive</span>
              </Link>
            </Button>
            <NewTaskForm />
          </div>
        </div>
      </TaskBoard>
    </div>
  );
}
