import type { TaskStatus } from "@/generated/prisma/enums";
import { TASK_STATUS_LABELS } from "@/lib/constants/tasks";
import { cn } from "@/lib/utils";

const tones: Record<TaskStatus, string> = {
  TODO: "border-border bg-muted text-muted-foreground",
  IN_PROGRESS: "border-primary/30 bg-primary/10 text-primary",
  COMPLETED: "border-delta/30 bg-delta/10 text-delta",
  MISSED: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function ScheduleStatus({ status }: { status: TaskStatus }) {
  return (
    <span aria-label={"Status: " + TASK_STATUS_LABELS[status]} className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium", tones[status])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {TASK_STATUS_LABELS[status]}
    </span>
  );
}
