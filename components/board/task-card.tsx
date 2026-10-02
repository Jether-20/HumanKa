import { CalendarDays, Clock3, Flag } from "lucide-react";

import { DraggableTask } from "@/components/board/draggable-task";
import { TaskEditor } from "@/components/board/task-editor";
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
import type { BoardTask } from "@/lib/tasks";
import { cn } from "@/lib/utils";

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

export function TaskCard({ task, pending = false }: { task: BoardTask; pending?: boolean }) {
  const due = dueDateTone(task);
  const time = task.dueTime
    ? `${formatDueTime(task.dueTime)}${task.schedule?.endTime ? ` – ${formatDueTime(task.schedule.endTime)}` : ""}`
    : null;
  const viewer = (
    <TaskViewer
      title={task.title}
      notes={task.notes ?? ""}
      dueDate={task.dueDate ? formatDueDate(task.dueDate) : null}
      dueTime={time}
      priority={TASK_PRIORITY_LABELS[task.priority]}
      status={TASK_STATUS_LABELS[task.status]}
    />
  );
  const priorityTone = {
    [TaskPriority.LOW]: "border-delta/35 bg-delta/10 text-delta",
    [TaskPriority.MEDIUM]: "border-primary/35 bg-primary/10 text-primary",
    [TaskPriority.HIGH]:
      "border-destructive/35 bg-destructive/10 text-destructive",
  }[task.priority];

  return (
    <DraggableTask id={task.id} status={task.status} disabled={pending}>
      <div
        className={cn(
          "relative z-10 flex w-fit min-w-36 items-center gap-1.5 rounded-tl-xl rounded-tr-[1.75rem] border border-b-0 px-4 py-2 pr-7 text-[0.65rem] font-semibold tracking-wide uppercase after:absolute after:-bottom-px after:right-px after:left-px after:h-px after:bg-card",
          priorityTone
        )}
      >
        <Flag className="size-3" />
        {TASK_PRIORITY_LABELS[task.priority]}
      </div>

      <div className="bg-card -mt-px rounded-tr-xl rounded-b-xl border px-4 pt-4 pb-4 shadow-sm">
        <h3
          className={cn(
            "text-base leading-snug font-semibold",
            task.status === TaskStatus.COMPLETED && "text-muted-foreground"
          )}
        >
          {task.title}
        </h3>

        {due || task.dueTime ? (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 font-mono text-xs">
            {due ? (
              <span className={cn("flex items-center gap-1.5", due.className)}>
                <CalendarDays className="size-3.5" />
                {due.text}
              </span>
            ) : null}
            {task.dueTime ? (
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Clock3 className="size-3.5" />
                {time}
              </span>
            ) : null}
          </div>
        ) : null}

        {task.notes ? (
          <p className="text-muted-foreground mt-4 line-clamp-3 text-sm leading-relaxed">
            {task.notes}
          </p>
        ) : null}

        <div className="mt-4 border-t pt-3">
          {pending || task.status === TaskStatus.COMPLETED || task.schedule ? viewer : (
            <TaskEditor
              id={task.id}
              title={task.title}
              defaults={{
                title: task.title,
                notes: task.notes ?? "",
                dueDate: dueDateInputValue(task.dueDate),
                dueTime: task.dueTime ?? "",
                priority: task.priority,
              }}
              secondaryAction={viewer}
            />
          )}
        </div>
      </div>
    </DraggableTask>
  );
}
