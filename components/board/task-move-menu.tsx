"use client";

import { ArrowRightLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { TaskStatus } from "@/generated/prisma/enums";
import { BOARD_COLUMNS } from "@/lib/constants/tasks";

/**
 * The keyboard and touch alternative to dragging: lists the other columns and
 * hands the choice to the same `onMove` the drop zones call.
 */
export function TaskMoveMenu({
  title,
  status,
  pending,
  onMove,
  triggerClassName,
}: {
  title: string;
  status: TaskStatus;
  pending: boolean;
  onMove: (status: TaskStatus) => void;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative" data-open={open || undefined}>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className={triggerClassName}
        aria-label={`Move ${title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Move"
        disabled={pending}
        onClick={() => setOpen((current) => !current)}
      >
        <ArrowRightLeft className="size-3.5" />
      </Button>

      {open ? (
        <ul role="menu" aria-label={`Move ${title} to`} className="bg-popover text-popover-foreground absolute top-full right-0 z-20 mt-1 min-w-40 rounded-lg border p-1 shadow-md">
          {BOARD_COLUMNS.filter((column) => column.status !== status).map((column) => (
            <li key={column.status} role="none">
              <button
                type="button"
                role="menuitem"
                className="hover:bg-accent focus-visible:bg-accent w-full rounded-md px-2.5 py-1.5 text-left text-sm outline-none"
                onClick={() => {
                  setOpen(false);
                  onMove(column.status);
                }}
              >
                Move to {column.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
