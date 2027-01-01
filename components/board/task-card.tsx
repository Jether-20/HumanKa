"use client";

import { CalendarDays, CheckCircle2, Clock3 } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";

import { DraggableTask } from "@/components/board/draggable-task";
import { TaskEditor } from "@/components/board/task-editor";
import { TaskMoveMenu } from "@/components/board/task-move-menu";
import { TaskTimerRow } from "@/components/board/task-timer";
import { TaskViewer } from "@/components/board/task-viewer";
import { TaskPriority, TaskStatus } from "@/generated/prisma/enums";
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
} from "@/lib/constants/tasks";
import {
  daysUntilDue,
  dueDateInputValue,
  formatDueDate,
  formatDueTime,
} from "@/lib/task-format";
import type { TaskSession } from "@/lib/task-timer";
import type { BoardTask } from "@/lib/tasks";
import { cn } from "@/lib/utils";

/**
 * Priority shows as the card's left edge and a pill. Teal stays reserved for
 * Completed and amber for In Progress, so Medium is orange and Low is sky.
 */
const PRIORITY_STYLES = {
  [TaskPriority.HIGH]: {
    label: "High",
    edge: "border-l-red-500",
    pill: "bg-red-500/10 text-red-700 dark:bg-red-400/15 dark:text-red-300",
  },
  [TaskPriority.MEDIUM]: {
    label: "Medium",
    edge: "border-l-orange-500",
    pill: "bg-orange-500/10 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300",
  },
  [TaskPriority.LOW]: {
    label: "Low",
    edge: "border-l-sky-500",
    pill: "bg-sky-500/10 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
  },
};

/**
 * How a due date reads depends on how close it is. A finished task is never
 * late, however long it sat, so Completed opts out of the overdue treatment.
 */
function dueDateTone(task: BoardTask) {
  if (!task.dueDate) return null;

  const days = daysUntilDue(task.dueDate);
  const stamp = formatDueDate(task.dueDate);

  if (task.status === TaskStatus.COMPLETED) {
    return { text: stamp, className: "text-muted-foreground" };
  }
  if (days < 0) {
    return {
      text: `${stamp} · ${Math.abs(days)}d late`,
      className: "text-destructive",
    };
  }
  if (days === 0) {
    return { text: `${stamp} · today`, className: "text-delta" };
  }
  return { text: stamp, className: "text-muted-foreground" };
}

export type TaskTimerProps = {
  sessions: TaskSession[];
  serverNow: number;
  onStart: (task: BoardTask) => void;
  onPause: (task: BoardTask) => void;
};

export function TaskCard({
  task,
  pending = false,
  onMove,
  timer,
}: {
  task: BoardTask;
  pending?: boolean;
  onMove: (id: string, status: TaskStatus) => void;
  timer: TaskTimerProps;
}) {
  const viewerRef = useRef<HTMLDialogElement>(null);
  const due = dueDateTone(task);
  const time = task.dueTime
    ? `${formatDueTime(task.dueTime)}${task.schedule?.endTime ? ` – ${formatDueTime(task.schedule.endTime)}` : ""}`
    : null;
  const completed = task.status === TaskStatus.COMPLETED;
  // Completed and Schedule-owned tasks stay read-only on the board, as before.
  const editable = !pending && !completed && !task.schedule;
  const priority = PRIORITY_STYLES[task.priority];
  const quickAction = "size-7 text-muted-foreground hover:text-foreground";

  function openDetails() {
    if (!viewerRef.current?.open) viewerRef.current?.showModal();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openDetails();
    }
  }

  return (
    <DraggableTask id={task.id} status={task.status} disabled={pending}>
      <div className={cn("bg-card group relative rounded-lg border border-l-[3px] has-[[data-open]]:z-30", priority.edge)}>
        {/* The top of the card opens the details. Quick actions and the timer sit beside it,
            not inside it, so no button is nested in another. */}
        <div
          role="button"
          tabIndex={0}
          aria-haspopup="dialog"
          onClick={openDetails}
          onKeyDown={onKeyDown}
          className="hover:bg-muted/40 focus-visible:ring-ring cursor-pointer rounded-md px-3 py-2.5 outline-none transition-colors focus-visible:ring-2"
        >
          {/* On touch screens the quick actions always show, so keep the title clear of them. */}
          <div className="flex items-start gap-2 [@media(hover:none)]:pr-16">
            <h3
              className={cn(
                "min-w-0 flex-1 text-sm leading-snug font-semibold break-words",
                completed && "text-muted-foreground line-through"
              )}
            >
              {task.title}
            </h3>
            {completed ? (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-500 dark:text-emerald-400" aria-label="Completed" />
            ) : null}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", priority.pill)}>
              {priority.label}
            </span>
            {due ? (
              <span className={cn("flex items-center gap-1 font-mono", due.className)}>
                <CalendarDays className="size-3.5" />
                {due.text}
              </span>
            ) : null}
            {time ? (
              <span className="text-muted-foreground flex items-center gap-1 font-mono">
                <Clock3 className="size-3.5" />
                {time}
              </span>
            ) : null}
          </div>

          {task.notes ? (
            <p className="text-muted-foreground mt-2 line-clamp-2 text-xs leading-relaxed">
              {task.notes}
            </p>
          ) : null}
        </div>

        <TaskTimerRow
          task={task}
          sessions={timer.sessions.filter((session) => session.taskId === task.id)}
          serverNow={timer.serverNow}
          pending={pending}
          onStart={() => timer.onStart(task)}
          onPause={() => timer.onPause(task)}
        />

        {/* Shown on hover or keyboard focus; always on touch screens, which have no hover. */}
        <div className="bg-card absolute top-1.5 right-1.5 flex items-center rounded-md border opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 has-[[data-open]]:opacity-100 [@media(hover:none)]:opacity-100">
          {editable ? (
            <TaskEditor
              id={task.id}
              title={task.title}
              triggerClassName={quickAction}
              defaults={{
                title: task.title,
                notes: task.notes ?? "",
                dueDate: dueDateInputValue(task.dueDate),
                dueTime: task.dueTime ?? "",
                priority: task.priority,
              }}
            />
          ) : null}
          <TaskMoveMenu
            title={task.title}
            status={task.status}
            pending={pending}
            triggerClassName={quickAction}
            onMove={(status) => onMove(task.id, status)}
          />
        </div>

        <TaskViewer
          ref={viewerRef}
          title={task.title}
          notes={task.notes ?? ""}
          dueDate={task.dueDate ? formatDueDate(task.dueDate) : null}
          dueTime={time}
          priority={TASK_PRIORITY_LABELS[task.priority]}
          status={TASK_STATUS_LABELS[task.status]}
        />
      </div>
    </DraggableTask>
  );
}
