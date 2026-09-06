import { Flag } from "lucide-react";

import { MoveActions } from "@/components/board/move-actions";
import { TaskEditor } from "@/components/board/task-editor";
import { TaskPriority, TaskStatus } from "@/generated/prisma/enums";
import { TASK_PRIORITY_LABELS } from "@/lib/constants/tasks";
import {
  daysUntilDue,
  dueDateInputValue,
  formatDueDate,
  formatEstimate,
  type BoardTask,
} from "@/lib/tasks";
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
    return { text: `due ${stamp}`, className: "text-muted-foreground" };
  }
  if (days < 0) {
    return {
      text: `due ${stamp} · ${Math.abs(days)}d late`,
      className: "text-destructive",
    };
  }
  if (days === 0) {
    return { text: `due ${stamp} · today`, className: "text-delta" };
  }
  return { text: `due ${stamp}`, className: "text-muted-foreground" };
}

export function TaskCard({ task }: { task: BoardTask }) {
  const due = dueDateTone(task);
  const priorityTone = {
    [TaskPriority.LOW]: "border-delta/35 bg-delta/10 text-delta",
    [TaskPriority.MEDIUM]: "border-primary/35 bg-primary/10 text-primary",
    [TaskPriority.HIGH]:
      "border-destructive/35 bg-destructive/10 text-destructive",
  }[task.priority];

  return (
    <article className="bg-card relative mt-3 rounded-lg border px-4 pt-6 pb-4 shadow-xs">
      <div
        className={cn(
          "absolute -top-3 left-3 flex items-center gap-1.5 rounded-md border px-2 py-1 text-[0.65rem] font-semibold tracking-wide uppercase",
          priorityTone
        )}
      >
        <Flag className="size-3" />
        {TASK_PRIORITY_LABELS[task.priority]}
      </div>
      <h3
        className={cn(
          "leading-snug font-medium",
          task.status === TaskStatus.COMPLETED && "text-muted-foreground"
        )}
      >
        {task.title}
      </h3>

      {task.notes ? (
        <p className="text-muted-foreground mt-2 line-clamp-3 text-sm leading-relaxed">
          {task.notes}
        </p>
      ) : null}

      {due || task.estimateMinutes ? (
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs">
          {due ? <span className={due.className}>{due.text}</span> : null}
          {task.estimateMinutes ? (
            <span className="text-muted-foreground">
              est {formatEstimate(task.estimateMinutes)}
            </span>
          ) : null}
        </p>
      ) : null}

      {/* Move first and always visible; edit folds away underneath so an open
          form gets the full width of the card rather than sharing a row. */}
      <div className="mt-4 grid gap-3 border-t pt-3">
        <MoveActions id={task.id} title={task.title} status={task.status} />
        <TaskEditor
          id={task.id}
          title={task.title}
          defaults={{
            title: task.title,
            notes: task.notes ?? "",
            dueDate: dueDateInputValue(task.dueDate),
            estimateMinutes: task.estimateMinutes?.toString() ?? "",
            priority: task.priority,
          }}
        />
      </div>
    </article>
  );
}
