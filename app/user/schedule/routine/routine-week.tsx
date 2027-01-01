"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Clock, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";

import { useConfirm } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { deleteRoutineItem } from "@/lib/actions/routine";
import { ROUTINE_WEEKDAYS, routineForDay, type RoutineBlock } from "@/lib/routine";
import { routineTimeLabel } from "@/lib/schedule-calendar";
import { cn } from "@/lib/utils";
import { RoutineForm } from "./routine-form";

export function RoutineWeek({ items, today }: { items: RoutineBlock[]; today: number }) {
  const [selected, setSelected] = useState(today);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<RoutineBlock | undefined>();
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (isFormOpen) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [isFormOpen]);

  const selectedDay = ROUTINE_WEEKDAYS.find((day) => day.value === selected) ?? ROUTINE_WEEKDAYS[0];
  const blocks = routineForDay(items, selected);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {ROUTINE_WEEKDAYS.map((day) => {
          const count = routineForDay(items, day.value).length;
          const active = day.value === selected;
          return (
            <button key={day.value} type="button" aria-pressed={active} onClick={() => setSelected(day.value)}
              className={cn("bg-card rounded-xl border p-3 text-left transition-colors hover:border-primary/60",
                active && "border-primary bg-primary/5 ring-2 ring-primary/20")}>
              <span className={cn("block text-sm font-semibold", active && "text-primary")}>
                {day.short}{day.value === today ? <span className="text-muted-foreground font-normal"> · today</span> : null}
              </span>
              <span className="text-muted-foreground mt-1 block text-xs">{count} block{count === 1 ? "" : "s"}</span>
            </button>
          );
        })}
      </div>

      <section aria-labelledby="routine-day-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="routine-day-heading" className="text-lg font-semibold">{selectedDay.label}</h2>
            <p className="text-muted-foreground text-sm">Philippine time (UTC+8)</p>
          </div>
          <Button type="button" onClick={() => { setEditing(undefined); setIsFormOpen(true); }}>
            <Plus className="size-4" />Add block
          </Button>
        </div>
        {blocks.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <Plus aria-hidden className="text-muted-foreground mx-auto mb-3 size-8" />
            <p className="font-medium">No routine for {selectedDay.label}</p>
            <p className="text-muted-foreground mt-1 text-sm">Add blocks like wake up, meals, work, and sleep.</p>
          </div>
        ) : (
          <ol className="space-y-3">
            {blocks.map((block) => (
              <RoutineCard key={block.id} block={block} onEdit={() => { setEditing(block); setIsFormOpen(true); }} />
            ))}
          </ol>
        )}
      </section>

      <dialog ref={dialogRef} aria-labelledby="routine-modal-title"
        onClose={() => setIsFormOpen(false)}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setIsFormOpen(false);
        }}
        className="bg-card text-card-foreground m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border p-1 shadow-2xl backdrop:bg-black/40">
        <Button type="button" variant="ghost" size="icon" className="absolute top-4 right-4 z-10" aria-label="Close routine form" onClick={() => setIsFormOpen(false)}><X /></Button>
        <div id="routine-modal-title" className="sr-only">{editing ? "Edit routine block" : "Add routine block"}</div>
        {isFormOpen && <RoutineForm key={editing?.id ?? selected} day={selected} block={editing} onSuccess={() => setIsFormOpen(false)} />}
      </dialog>
    </div>
  );
}

function RoutineCard({ block, onEdit }: { block: RoutineBlock; onEdit: () => void }) {
  const confirm = useConfirm();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const days = ROUTINE_WEEKDAYS.filter((day) => block.days.includes(day.value)).map((day) => day.short).join(", ");

  return (
    <li className="bg-card rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="text-brand flex items-center gap-2 text-sm font-medium"><Clock className="size-4" />{routineTimeLabel(block)}</span>
          <h3 className="mt-1 break-words font-semibold">{block.title}</h3>
          <p className="text-muted-foreground mt-1 text-xs">{block.days.length === 7 ? "Every day" : days}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onEdit} aria-label={`Edit ${block.title}`}>
            <Pencil className="size-3.5" />Edit
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={pending} aria-label={`Delete ${block.title}`}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={async () => {
              const repeats = block.days.length === 7 ? "It repeats every day. " : block.days.length > 1 ? `It repeats on ${days}. ` : "";
              if (!(await confirm({
                title: `Delete “${block.title}”?`,
                message: `${repeats}${repeats ? "All of them will be removed, and this" : "This"} cannot be undone.`,
                action: "Delete",
                destructive: true,
              }))) return;
              setError(null);
              const data = new FormData();
              data.set("id", block.id);
              startTransition(async () => {
                try {
                  const result = await deleteRoutineItem(data);
                  if (!result.ok) setError(result.error);
                } catch {
                  setError("Could not delete your routine. Please try again.");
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
