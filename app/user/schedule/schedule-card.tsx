"use client";

import { useState, useTransition } from "react";
import { format, parseISO } from "date-fns";
import { Clock, Flag, Loader2, Pencil, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { deleteSchedule } from "@/lib/actions/schedules";
import { TASK_PRIORITY_LABELS } from "@/lib/constants/tasks";
import { formatScheduleTimeRange } from "@/lib/schedule-calendar";
import { isUnfinished } from "@/lib/task-lifecycle";
import { cn } from "@/lib/utils";
import { ScheduleStatus } from "./schedule-status";
import type { ScheduleCalendarItem } from "./schedule-week";

const priorityTone = {
  LOW: "border-delta/35 bg-delta/10 text-delta",
  MEDIUM: "border-primary/35 bg-primary/10 text-primary",
  HIGH: "border-destructive/35 bg-destructive/10 text-destructive",
};

export function ScheduleCard({ schedule, today, onEdit }: {
  schedule: ScheduleCalendarItem;
  today: string;
  onEdit: () => void;
}) {
  const confirm = useConfirm();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const completed = schedule.status === "COMPLETED";
  const unfinished = !schedule.archived && isUnfinished(schedule.status, schedule.endDate, today);
  const editable = schedule.endDate >= today && schedule.status !== "MISSED" && !completed && !schedule.archived;

  return (
    <li className="bg-card rounded-xl border p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <span className="text-brand flex items-center gap-2 text-sm font-medium"><Clock className="size-4" />{formatScheduleTimeRange(schedule.time, schedule.endTime)}</span>
        <ScheduleStatus status={schedule.status} unfinished={unfinished} />
      </div>
      <h3 className="break-words font-semibold">{schedule.title}</h3>
      <p className="text-muted-foreground mt-1 text-xs">
        {format(parseISO(schedule.date), "MMM d, yyyy")}
        {schedule.date !== schedule.endDate && <> &ndash; {format(parseISO(schedule.endDate), "MMM d, yyyy")}</>}
      </p>
      {schedule.notes && <p className="text-muted-foreground mt-2 whitespace-pre-wrap break-words text-sm">{schedule.notes}</p>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.65rem] font-semibold tracking-wide uppercase", priorityTone[schedule.priority])}>
          <Flag className="size-3" />{TASK_PRIORITY_LABELS[schedule.priority]}
        </span>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={!editable || pending} onClick={onEdit}
            // Keep pointer events on a disabled Edit so hover shows the not-allowed cursor and the read-only tooltip.
            className="disabled:pointer-events-auto disabled:cursor-not-allowed disabled:hover:bg-background disabled:hover:text-foreground" aria-label={`Edit ${schedule.title}`} title={!editable ? (completed ? "Completed schedules are read-only" : unfinished ? "Choose Continue today on the Board to edit this" : "Past schedules are read-only") : undefined}>
            <Pencil className="size-3.5" />Edit
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={pending} aria-label={`Delete ${schedule.title}`}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={async () => {
              if (!(await confirm({
                title: `Delete “${schedule.title}”?`,
                message: "It will be removed from Schedule and the Board. You can restore it from Archive on the Board.",
                action: "Delete",
                destructive: true,
              }))) return;
              setError(null);
              const data = new FormData();
              data.set("id", schedule.id);
              startTransition(async () => {
                try {
                  const result = await deleteSchedule(data);
                  if (!result.ok) setError(result.error);
                } catch {
                  setError("Could not delete your schedule. Please try again.");
                }
              });
            }}>
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
            {pending ? "Deleting..." : "Delete"}
          </Button>
        </div>
      </div>
      {error && <p role="alert" className="text-destructive mt-3 text-sm">{error}</p>}
    </li>
  );
}
