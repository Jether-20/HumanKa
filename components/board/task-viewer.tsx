"use client";

import { X } from "lucide-react";
import { useId, useRef } from "react";

import { Button } from "@/components/ui/button";

export function TaskViewer({
  title,
  notes,
  dueDate,
  dueTime,
  priority,
  status,
}: {
  title: string;
  notes: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: string;
  status: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        className="text-muted-foreground hover:text-foreground text-xs font-medium"
        onClick={() => dialogRef.current?.showModal()}
      >
        View
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="bg-card text-card-foreground m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border p-0 shadow-2xl backdrop:bg-black/50"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Task details
              </p>
              <h2 id={titleId} className="mt-1 text-xl font-semibold">
                {title}
              </h2>
            </div>
            <form method="dialog">
              <Button
                type="submit"
                size="icon"
                variant="ghost"
                className="size-8"
                aria-label="Close task details"
              >
                <X className="size-4" />
              </Button>
            </form>
          </div>

          <dl className="mt-6 grid gap-5 sm:grid-cols-2">
            <Detail label="Status" value={status} />
            <Detail label="Priority" value={priority} />
            <Detail label="Due date" value={dueDate ?? "No due date"} />
            <Detail label="Time" value={dueTime ?? "No time"} />
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground text-xs font-medium uppercase">
                Notes
              </dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
                {notes || "No notes added."}
              </dd>
            </div>
          </dl>
        </div>
      </dialog>
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs font-medium uppercase">
        {label}
      </dt>
      <dd className="mt-1 text-sm">{value}</dd>
    </div>
  );
}
