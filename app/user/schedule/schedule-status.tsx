import type { TaskStatus } from "@/generated/prisma/enums";
import { TASK_STATUS_LABELS } from "@/lib/constants/tasks";
import { cn } from "@/lib/utils";

const tones: Record<TaskStatus, string> = {
  TODO: "border-border bg-muted text-muted-foreground",
  IN_PROGRESS: "border-primary/30 bg-primary/10 text-primary",
  COMPLETED: "border-delta/30 bg-delta/10 text-delta",
  MISSED: "border-destructive/30 bg-destructive/10 text-destructive",
};

/** `unfinished` marks an open task whose dates have passed; it waits on the board. */
export function ScheduleStatus({ status, unfinished = false }: { status: TaskStatus; unfinished?: boolean }) {
  const label = unfinished ? "Unfinished" : TASK_STATUS_LABELS[status];
  return (
    <span aria-label={"Status: " + label} className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium", unfinished ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" : tones[status])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
