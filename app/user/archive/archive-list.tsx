"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { Archive, CalendarDays, Undo2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { TaskStatus } from "@/generated/prisma/enums";
import { restoreTask } from "@/lib/actions/tasks";
import { formatDueDate } from "@/lib/task-format";
import { ScheduleStatus } from "../schedule/schedule-status";

/** Dates are Philippine calendar days as `YYYY-MM-DD`. */
type ArchivedTask = {
  id: string; title: string; notes: string | null; status: TaskStatus;
  startDate: string; dueDate: string; archivedOn: string; source: string | null;
};

const day = (key: string) => formatDueDate(new Date(key));

/** Where a restored task shows up again. */
function destination(task: ArchivedTask, today: string): { text: string; href: string; label: string } {
  const open = task.status === "TODO" || task.status === "IN_PROGRESS";
  if (open && task.startDate <= today) return { text: "It is back on the Board.", href: "/dashboard", label: "Open Board" };
  if (task.source) return { text: `It is back in Schedule on ${day(task.startDate)}.`, href: `/user/schedule?date=${task.startDate}`, label: "Open Schedule" };
  return { text: `It will be on the Board on ${day(task.startDate)}.`, href: "/dashboard", label: "Open Board" };
}

export function ArchiveList({ tasks: saved, today }: { tasks: ArchivedTask[]; today: string }) {
  const [tasks, remove] = useOptimistic(saved, (list, id: string) => list.filter((task) => task.id !== id));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState<ArchivedTask | null>(null);
  const place = restored && destination(restored, today);

  function restore(task: ArchivedTask) {
    setError(null);
    setRestored(null);
    startTransition(async () => {
      // Shown at once; a failed save brings the row back.
      remove(task.id);
      const data = new FormData();
      data.set("id", task.id);
      try {
        const result = await restoreTask(data);
        if (result.ok) setRestored(task);
        else setError(result.error);
      } catch {
        setError("Could not restore that task. Please try again.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div role="status" className="empty:hidden">
        {restored && place ? (
          <div className="border-primary/40 bg-primary/5 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
            <p className="min-w-0 flex-1 break-words">Restored “{restored.title}”. {place.text}</p>
            <Button asChild size="sm" variant="outline"><Link href={place.href}>{place.label}</Link></Button>
          </div>
        ) : null}
      </div>
      {error ? <p role="alert" className="text-destructive text-sm">{error}</p> : null}

      {tasks.length === 0 ? (
        <div className="text-muted-foreground flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-14 text-center text-sm">
          <Archive className="size-5 opacity-50" aria-hidden />
          <p>Nothing archived.</p>
        </div>
      ) : (
        <ul className="bg-card divide-y rounded-xl border">
          {tasks.map((task) => (
            <li key={task.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="text-sm font-semibold break-words">{task.title}</h2>
                {task.notes ? <p className="text-muted-foreground mt-1 line-clamp-2 text-xs leading-relaxed break-words">{task.notes}</p> : null}
                <p className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="flex items-center gap-1"><CalendarDays className="size-3.5" aria-hidden />{task.startDate === task.dueDate ? day(task.dueDate) : `${day(task.startDate)} – ${day(task.dueDate)}`}</span>
                  <span>Archived {day(task.archivedOn)}</span>
                  {task.source ? <span>From {task.source}</span> : null}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <ScheduleStatus status={task.status} />
                <Button type="button" size="sm" variant="outline" disabled={pending} aria-label={`Restore ${task.title}`} onClick={() => restore(task)}><Undo2 />Restore</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
