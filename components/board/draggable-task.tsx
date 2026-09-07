"use client";

import type { DragEvent, ReactNode } from "react";

import { TASK_DRAG_TYPE } from "@/lib/task-drag";

export function DraggableTask({
  id,
  status,
  children,
}: {
  id: string;
  status: string;
  children: ReactNode;
}) {
  function handleDragStart(event: DragEvent<HTMLElement>) {
    const target = event.target as HTMLElement;

    if (target.closest("a, button, form, input, select, summary, textarea")) {
      event.preventDefault();
      return;
    }

    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(
      TASK_DRAG_TYPE,
      JSON.stringify({ id, status })
    );
    event.currentTarget.dataset.dragging = "true";
  }

  return (
    <article
      draggable
      onDragStart={handleDragStart}
      onDragEnd={(event) => {
        delete event.currentTarget.dataset.dragging;
      }}
      className="mt-3 cursor-grab select-none active:cursor-grabbing data-[dragging=true]:opacity-50"
    >
      {children}
    </article>
  );
}
