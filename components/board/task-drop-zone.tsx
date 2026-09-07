"use client";

import { useState, useTransition, type DragEvent, type ReactNode } from "react";

import type { TaskStatus } from "@/generated/prisma/enums";
import { moveTask } from "@/lib/actions/tasks";
import { TASK_DRAG_TYPE } from "@/lib/task-drag";
import { cn } from "@/lib/utils";

export function TaskDropZone({
  status,
  empty,
  hasTasks,
  children,
}: {
  status: TaskStatus;
  empty: string;
  hasTasks: boolean;
  children: ReactNode;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function acceptsTask(event: DragEvent<HTMLDivElement>) {
    return Array.from(event.dataTransfer.types).includes(TASK_DRAG_TYPE);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (!acceptsTask(event)) return;

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setIsDragOver(true);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (!acceptsTask(event)) return;

    event.preventDefault();
    setIsDragOver(false);

    try {
      const task = JSON.parse(event.dataTransfer.getData(TASK_DRAG_TYPE)) as {
        id?: unknown;
        status?: unknown;
      };

      if (typeof task.id !== "string" || task.status === status) return;

      const formData = new FormData();
      formData.set("id", task.id);
      formData.set("status", status);

      setError(null);
      startTransition(async () => {
        const result = await moveTask(formData);
        if (!result.ok) setError(result.error);
      });
    } catch {
      setError("Could not move that task.");
    }
  }

  return (
    <div
      aria-busy={pending}
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={cn(
        "bg-card/40 min-h-80 flex-1 rounded-tr-xl rounded-b-xl border p-3 transition-colors",
        isDragOver && "border-primary bg-primary/5"
      )}
    >
      {hasTasks ? <ol className="grid gap-4">{children}</ol> : (
        <p className="text-muted-foreground p-2 text-sm leading-relaxed">
          {empty}
        </p>
      )}

      {error ? (
        <p className="text-destructive mt-3 text-xs" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
