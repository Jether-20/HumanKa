"use client";

import { useState, type DragEvent, type ReactNode } from "react";

import type { TaskStatus } from "@/generated/prisma/enums";
import { TASK_DRAG_TYPE } from "@/lib/task-drag";
import { cn } from "@/lib/utils";

/**
 * The whole column accepts drops, header included, so a card can land anywhere
 * inside it. The column supplies its own look through `className`.
 */
export function TaskDropZone({
  status,
  children,
  className,
  pending,
  onMove,
}: {
  status: TaskStatus;
  children: ReactNode;
  className?: string;
  pending: boolean;
  onMove: (id: string, status: TaskStatus) => void;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function acceptsTask(event: DragEvent<HTMLDivElement>) {
    return Array.from(event.dataTransfer.types).includes(TASK_DRAG_TYPE);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (pending || !acceptsTask(event)) return;

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setIsDragOver(true);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (pending || !acceptsTask(event)) return;

    event.preventDefault();
    setIsDragOver(false);

    try {
      const task = JSON.parse(event.dataTransfer.getData(TASK_DRAG_TYPE)) as {
        id?: unknown;
        status?: unknown;
      };

      if (typeof task.id !== "string" || task.status === status) return;

      setError(null);
      onMove(task.id, status);
    } catch {
      setError("Could not move that task.");
    }
  }

  return (
    <div
      aria-busy={pending}
      onDragOver={handleDragOver}
      onDragLeave={(event) => {
        // Moving between children fires dragleave on the parent; only a real exit clears it.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragOver(false);
      }}
      onDrop={handleDrop}
      className={cn(className, "transition-colors", isDragOver && "border-primary bg-primary/5")}
    >
      {children}

      {error ? (
        <p className="text-destructive px-3 pb-3 text-xs" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
