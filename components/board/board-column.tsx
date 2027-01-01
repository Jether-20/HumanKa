"use client";

import { CheckCircle2, ListTodo, MoveRight, Plus } from "lucide-react";
import { useRef } from "react";

import { AddTaskDialog } from "@/components/board/new-task-form";
import { TaskCard, type TaskTimerProps, type UnfinishedProps } from "@/components/board/task-card";
import { TaskDropZone } from "@/components/board/task-drop-zone";
import { Button } from "@/components/ui/button";
import { TaskStatus } from "@/generated/prisma/enums";
import type { BoardTask } from "@/lib/tasks";
import { cn } from "@/lib/utils";

/** Each column's color: gray to do, amber in progress, brand teal completed. */
const COLUMN_STYLES = {
  [TaskStatus.TODO]: {
    accent: "bg-zinc-400 dark:bg-zinc-500",
    edge: "border-t-zinc-400 dark:border-t-zinc-500",
    pill: "bg-zinc-500/10 text-zinc-600 dark:bg-zinc-400/15 dark:text-zinc-300",
    emptyIcon: ListTodo,
  },
  [TaskStatus.IN_PROGRESS]: {
    accent: "bg-amber-500 dark:bg-amber-400",
    edge: "border-t-amber-500 dark:border-t-amber-400",
    pill: "bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
    emptyIcon: MoveRight,
  },
  [TaskStatus.COMPLETED]: {
    accent: "bg-teal-600 dark:bg-teal-400",
    edge: "border-t-teal-600 dark:border-t-teal-400",
    pill: "bg-teal-600/10 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300",
    emptyIcon: CheckCircle2,
  },
} satisfies Partial<Record<TaskStatus, unknown>>;

export function BoardColumn({
  id,
  status,
  label,
  empty,
  tasks,
  pending,
  onMove,
  timer,
  unfinished,
}: {
  id: string;
  status: keyof typeof COLUMN_STYLES;
  label: string;
  empty: string;
  tasks: BoardTask[];
  pending: boolean;
  onMove: (id: string, status: TaskStatus) => void;
  timer: TaskTimerProps;
  unfinished: UnfinishedProps;
}) {
  const headingId = `column-${id}`;
  const addRef = useRef<HTMLDialogElement>(null);
  const style = COLUMN_STYLES[status];
  const EmptyIcon = style.emptyIcon;
  // New tasks always start in To Do, so only that column offers to add one.
  const canAdd = status === TaskStatus.TODO;
  const openAdd = () => addRef.current?.showModal();

  return (
    // Grid rows stretch every column to the tallest one; the flex chain below
    // passes that height down so the columns line up at the bottom.
    <section aria-labelledby={headingId} className="flex min-w-72 flex-col">
      <TaskDropZone
        status={status}
        pending={pending}
        onMove={onMove}
        // The accent is the top border, so it follows the rounded corners.
        className={cn("bg-card/40 flex flex-1 flex-col rounded-xl border border-t-[3px]", style.edge)}
      >
        <header className="flex items-center gap-2 px-3 pt-2.5 pb-2">
          <span className={cn("size-2 rounded-full", style.accent)} aria-hidden />
          <h2 id={headingId} className="text-sm font-semibold">
            {label}
          </h2>
          <span className={cn("rounded-full px-2 py-0.5 font-mono text-xs tabular-nums", style.pill)}>
            {tasks.length}
          </span>
          {canAdd ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="text-muted-foreground hover:text-foreground ml-auto size-7"
              aria-label={`Add a task to ${label}`}
              title="Add task"
              onClick={openAdd}
            >
              <Plus className="size-4" />
            </Button>
          ) : null}
        </header>

        <div className="flex min-h-24 flex-1 flex-col px-2.5 pb-2.5">
          {tasks.length ? (
            <ol className="grid gap-2">
              {tasks.map((task) => (
                <li key={task.id}>
                  <TaskCard task={task} pending={pending} onMove={onMove} timer={timer} unfinished={unfinished} />
                </li>
              ))}
            </ol>
          ) : (
            <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center text-sm">
              <EmptyIcon className="size-5 opacity-50" aria-hidden />
              <p>{empty}</p>
              {canAdd ? (
                <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={openAdd}>
                  <Plus className="size-3.5" />
                  Add task
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </TaskDropZone>

      {canAdd ? <AddTaskDialog ref={addRef} /> : null}
    </section>
  );
}
