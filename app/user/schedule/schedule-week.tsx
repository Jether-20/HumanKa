"use client";

import { useMemo, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Clock, Flag, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { TaskPriority } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { TASK_PRIORITY_LABELS } from "@/lib/constants/tasks";
import { formatWeekRange, shiftWeek, weekDays } from "@/lib/schedule-calendar";
import { calendarDayKey } from "@/lib/calendar";
import { ScheduleForm } from "./schedule-form";

export type ScheduleCalendarItem = {
  id: string;
  title: string;
  notes: string | null;
  time: string;
  priority: keyof typeof TASK_PRIORITY_LABELS;
  date: string;
};

const dayFormatter = new Intl.DateTimeFormat("en-PH", { weekday: "short", timeZone: "UTC" });
const dateFormatter = new Intl.DateTimeFormat("en-PH", { day: "numeric", timeZone: "UTC" });

const priorityTone = {
  [TaskPriority.LOW]: "border-delta/35 bg-delta/10 text-delta",
  [TaskPriority.MEDIUM]: "border-primary/35 bg-primary/10 text-primary",
  [TaskPriority.HIGH]: "border-destructive/35 bg-destructive/10 text-destructive",
} as const;

export function ScheduleWeek({ start, selectedDate, schedules }: {
  start: string;
  selectedDate: string;
  schedules: ScheduleCalendarItem[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(selectedDate);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const days = useMemo(() => weekDays(start), [start]);
  const today = calendarDayKey(new Date());
  const visibleSelected = days.includes(selected) ? selected : selectedDate;
  const selectedSchedules = schedules.filter((schedule) => schedule.date === visibleSelected);
  const grouped = useMemo(() => {
    const map = new Map<string, ScheduleCalendarItem[]>();
    for (const schedule of schedules) map.set(schedule.date, [...(map.get(schedule.date) ?? []), schedule]);
    return map;
  }, [schedules]);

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
                <span className="text-muted-foreground block text-xs font-medium uppercase">{dayFormatter.format(new Date(`${day}T00:00:00Z`))}</span>
                <span className={cn("mt-1 block text-2xl font-semibold", active && "text-primary")}>{dateFormatter.format(new Date(`${day}T00:00:00Z`))}</span>
                <span className="text-muted-foreground mt-4 block text-xs">{daySchedules.length} schedule{daySchedules.length === 1 ? "" : "s"}</span>
                <span className="mt-2 block space-y-1">
                  {daySchedules.slice(0, 2).map((schedule) => <span key={schedule.id} className="block truncate text-xs"><span className="text-muted-foreground">{schedule.time}</span> {schedule.title}</span>)}
                </span>
              </div>
              <button type="button" disabled={!canAdd} onClick={() => { setSelected(day); setIsFormOpen(true); }} className={cn("bg-background text-primary hover:bg-primary hover:text-primary-foreground absolute top-3 right-3 z-20 flex size-7 items-center justify-center rounded-full border shadow-sm transition-colors", !canAdd && "cursor-not-allowed opacity-35 hover:bg-background hover:text-primary")} aria-label={canAdd ? `Add schedule for ${day}` : `Schedules cannot be added for ${day}`}><Plus className="size-4" /></button>
            </div>
          );
        })}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="selected-day-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="selected-day-heading" className="text-lg font-semibold">{new Date(`${visibleSelected}T00:00:00Z`).toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}</h2>
              <p className="text-muted-foreground text-sm">{selectedSchedules.length} schedule{selectedSchedules.length === 1 ? "" : "s"}</p>
            </div>
            <span className="text-muted-foreground hidden items-center gap-1 text-sm sm:flex"><CalendarPlus className="size-4" /> Selected day</span>
          </div>
          {selectedSchedules.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center"><Plus aria-hidden className="text-muted-foreground mx-auto mb-3 size-8" /><p className="font-medium">No schedules for this day</p><p className="text-muted-foreground mt-1 text-sm">{visibleSelected >= today ? "Use the plus button to add one." : "Schedules can only be added from today onwards."}</p></div> : <ul className="space-y-3">{selectedSchedules.map((schedule) => <li key={schedule.id} className="bg-card rounded-xl border p-5"><div className="mb-2 flex items-center justify-between gap-3"><span className="text-brand flex items-center gap-2 text-sm font-medium"><Clock className="size-4" />{schedule.time}</span><span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.65rem] font-semibold tracking-wide uppercase", priorityTone[schedule.priority])}><Flag className="size-3" />{TASK_PRIORITY_LABELS[schedule.priority]}</span></div><h3 className="break-words font-semibold">{schedule.title}</h3>{schedule.notes && <p className="text-muted-foreground mt-2 whitespace-pre-wrap break-words text-sm">{schedule.notes}</p>}</li>)}</ul>}
        </section>
      </div>

      {isFormOpen && (
        <div className="bg-foreground/40 fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4" role="presentation" onMouseDown={() => setIsFormOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="schedule-modal-title" className="bg-card relative max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl border p-1 shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
            <Button type="button" variant="ghost" size="icon" className="absolute top-4 right-4 z-10" aria-label="Close schedule form" onClick={() => setIsFormOpen(false)}><X /></Button>
            <div id="schedule-modal-title" className="sr-only">Create a schedule</div>
            <ScheduleForm key={visibleSelected} date={visibleSelected} onSuccess={() => setIsFormOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
