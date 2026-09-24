"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarPlus, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";

import { Button } from "@/components/ui/button";
import type { TaskStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { TASK_PRIORITY_LABELS } from "@/lib/constants/tasks";
import { formatScheduleTimeRange, formatWeekRange, shiftWeek, weekDays } from "@/lib/schedule-calendar";
import { scheduleIncludesDay } from "@/lib/task-lifecycle";
import { ScheduleCard } from "./schedule-card";

// Download the form and its validation code only when adding or editing.
const ScheduleForm = dynamic(() => import("./schedule-form").then((module) => module.ScheduleForm), {
  loading: () => <p role="status" className="text-muted-foreground p-5">Loading schedule form...</p>,
});

export type ScheduleCalendarItem = {
  id: string;
  title: string;
  notes: string | null;
  time: string;
  endTime: string | null;
  priority: keyof typeof TASK_PRIORITY_LABELS;
  date: string;
  endDate: string;
  taskId: string;
  status: TaskStatus;
  archived: boolean;
};

export function ScheduleWeek({ start, selectedDate, today, schedules }: {
  start: string;
  selectedDate: string;
  today: string;
  schedules: ScheduleCalendarItem[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(selectedDate);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleCalendarItem | undefined>();
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (isFormOpen) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [isFormOpen]);
  const days = useMemo(() => weekDays(start), [start]);
  const visibleSelected = days.includes(selected) ? selected : selectedDate;
  const grouped = useMemo(() => {
    const map = new Map<string, ScheduleCalendarItem[]>();
    for (const day of days) map.set(day, schedules.filter((schedule) => scheduleIncludesDay(schedule.date, schedule.endDate, day)));
    return map;
  }, [days, schedules]);
  const selectedSchedules = grouped.get(visibleSelected) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{formatWeekRange(days)}</h2>
          <p className="text-muted-foreground text-sm">Monday to Sunday · Philippine time (UTC+8)</p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="icon" aria-label="Previous week" onClick={() => router.push(`/user/schedule?date=${shiftWeek(start, -1)}`)}><ChevronLeft /></Button>
          <Button type="button" variant="outline" onClick={() => router.push("/user/schedule")}>Today</Button>
          <Button type="button" variant="outline" size="icon" aria-label="Next week" onClick={() => router.push(`/user/schedule?date=${shiftWeek(start, 1)}`)}><ChevronRight /></Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {days.map((day) => {
          const daySchedules = grouped.get(day) ?? [];
          const active = day === visibleSelected;
          const canAdd = day >= today;
          return (
            <div key={day} className={cn("bg-card relative min-h-44 rounded-xl border p-4 text-left transition-colors hover:border-primary/60", active && "border-primary bg-primary/5 ring-2 ring-primary/20")}>
              <button type="button" onClick={() => setSelected(day)} aria-pressed={active} className="absolute inset-0 rounded-xl text-left" aria-label={`Select ${day}`} />
              <div className="relative z-10 pointer-events-none pr-8">
                <span className="text-muted-foreground block text-xs font-medium uppercase">{format(parseISO(day), "EEE")}</span>
                <span className={cn("mt-1 block text-2xl font-semibold", active && "text-primary")}>{format(parseISO(day), "d")}</span>
                <span className="text-muted-foreground mt-4 block text-xs">{daySchedules.length} schedule{daySchedules.length === 1 ? "" : "s"}</span>
                <span className="mt-2 block space-y-1">
                  {daySchedules.slice(0, 2).map((schedule) => <span key={schedule.id} className="block truncate text-xs"><span className="text-muted-foreground">{formatScheduleTimeRange(schedule.time, schedule.endTime)}</span> {schedule.title}</span>)}
                </span>
              </div>
              <button type="button" disabled={!canAdd} onClick={() => { setSelected(day); setEditing(undefined); setIsFormOpen(true); }} className={cn("bg-background text-primary hover:bg-primary hover:text-primary-foreground absolute top-3 right-3 z-20 flex size-7 items-center justify-center rounded-full border shadow-sm transition-colors", !canAdd && "cursor-not-allowed opacity-35 hover:bg-background hover:text-primary")} aria-label={canAdd ? `Add schedule for ${day}` : `Schedules cannot be added for ${day}`}><Plus className="size-4" /></button>
            </div>
          );
        })}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="selected-day-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="selected-day-heading" className="text-lg font-semibold">{format(parseISO(visibleSelected), "EEEE, MMMM d, yyyy")}</h2>
              <p className="text-muted-foreground text-sm">{selectedSchedules.length} schedule{selectedSchedules.length === 1 ? "" : "s"}</p>
            </div>
            <span className="text-muted-foreground hidden items-center gap-1 text-sm sm:flex"><CalendarPlus className="size-4" /> Selected day</span>
          </div>
          {selectedSchedules.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <Plus aria-hidden className="text-muted-foreground mx-auto mb-3 size-8" />
              <p className="font-medium">No schedules for this day</p>
              <p className="text-muted-foreground mt-1 text-sm">{visibleSelected >= today ? "Use the plus button to add one." : "Schedules can only be added from today onwards."}</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {selectedSchedules.map((schedule) => (
                <ScheduleCard key={schedule.id} schedule={schedule} today={today} onEdit={() => {
                  setEditing(schedule);
                  setIsFormOpen(true);
                }} />
              ))}
            </ul>
          )}
        </section>
      </div>

      <dialog ref={dialogRef} aria-labelledby="schedule-modal-title"
        onClose={() => setIsFormOpen(false)}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setIsFormOpen(false);
        }}
        className="bg-card text-card-foreground m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border p-1 shadow-2xl backdrop:bg-black/40">
        <Button type="button" variant="ghost" size="icon" className="absolute top-4 right-4 z-10" aria-label="Close schedule form" onClick={() => setIsFormOpen(false)}><X /></Button>
        <div id="schedule-modal-title" className="sr-only">{editing ? "Edit schedule" : "Create a schedule"}</div>
        {isFormOpen && <ScheduleForm key={editing?.id ?? visibleSelected} date={visibleSelected} schedule={editing} onSuccess={() => setIsFormOpen(false)} />}
      </dialog>
    </div>
  );
}
