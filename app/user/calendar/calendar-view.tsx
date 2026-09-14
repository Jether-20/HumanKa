"use client";

import { Check, CheckCheck, ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { calendarCells, shiftMonth, type CalendarTask } from "@/lib/calendar";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dayLabel(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}

export function CalendarView({ month, today, days }: {
  month: string;
  today: string;
  days: Record<string, CalendarTask[]>;
}) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const monthDate = new Date(`${month}-01T00:00:00Z`);
  const monthName = monthDate.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const total = Object.values(days).reduce((sum, tasks) => sum + tasks.length, 0);
  const selectedTasks = selectedDay ? days[selectedDay] ?? [] : [];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
      <p className="text-muted-foreground mt-1 text-sm">A look back at what you got done. Pick a day to see your completed tasks.</p>
      <section aria-label="Completed tasks calendar" className="bg-card mt-8 rounded-2xl border p-3 shadow-sm sm:p-6 lg:p-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {monthName}<span className="text-muted-foreground font-normal">, {month.slice(0, 4)}</span>
            </h2>
            <p className="text-muted-foreground mt-1 text-xs sm:text-sm">
              <span className="text-primary font-semibold">{total}</span> completed {total === 1 ? "task" : "tasks"} this month
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Button asChild variant="outline" size="sm" className="mr-2">
              <Link href={`/user/calendar?month=${today.slice(0, 7)}`} scroll={false}>Today</Link>
            </Button>
            {month > "1000-01" && (
              <Button asChild variant="ghost" size="icon">
                <Link href={`/user/calendar?month=${shiftMonth(month, -1)}`} scroll={false} aria-label="Previous month"><ChevronLeft aria-hidden="true" /></Link>
              </Button>
            )}
            {month < "9999-12" && (
              <Button asChild variant="ghost" size="icon">
                <Link href={`/user/calendar?month=${shiftMonth(month, 1)}`} scroll={false} aria-label="Next month"><ChevronRight aria-hidden="true" /></Link>
              </Button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
          {WEEKDAYS.map((day) => (
            <div key={day} className="bg-secondary text-muted-foreground mb-1 rounded-full py-1.5 text-center text-[11px] font-medium sm:text-sm">{day}</div>
          ))}
          {calendarCells(month).map((day, index) => {
            if (!day) return <div key={`blank-${index}`} aria-hidden="true" />;
            const count = days[day]?.length ?? 0;
            const isToday = day === today;
            return (
              <button
                key={day}
                type="button"
                aria-label={`${dayLabel(day)}: ${count} completed ${count === 1 ? "task" : "tasks"}`}
                aria-current={isToday ? "date" : undefined}
                aria-haspopup="dialog"
                onClick={() => {
                  setSelectedDay(day);
                  dialogRef.current?.showModal();
                }}
                className={cn(
                  "relative flex min-h-16 min-w-0 flex-col items-center justify-center rounded-lg border border-transparent p-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:min-h-24 sm:rounded-xl sm:p-3 lg:min-h-28",
                  count ? "bg-primary/10 hover:bg-primary/20" : "bg-muted/40 hover:bg-muted",
                  isToday && "border-primary ring-1 ring-primary",
                )}
              >
                {count > 0 && <span className="bg-primary/15 text-primary flex size-7 items-center justify-center rounded-full sm:size-10"><Check className="size-4 sm:size-5" aria-hidden="true" /></span>}
                {count > 0 && <span className="text-primary mt-1 hidden text-[11px] font-medium sm:block">{count} done</span>}
                <span className={cn("absolute right-1.5 bottom-1 text-[10px] tabular-nums sm:right-2.5 sm:bottom-2 sm:text-xs", isToday ? "text-primary font-bold" : "text-muted-foreground")}>{Number(day.slice(-2))}</span>
              </button>
            );
          })}
        </div>
        <div className="text-muted-foreground mt-5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5"><span className="border-primary size-2.5 rounded-full border" />Today</span>
            <span className="flex items-center gap-1.5"><span className="bg-primary size-2.5 rounded-full" />Completed tasks</span>
          </div>
          <span>Philippine time</span>
        </div>
      </section>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) event.currentTarget.close();
          }
        }}
        className="bg-card text-card-foreground m-auto max-h-[85dvh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border p-0 shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-primary text-xs font-medium tracking-wider uppercase">Completed tasks</p>
              <h2 id={titleId} className="mt-2 text-xl font-semibold">{selectedDay ? dayLabel(selectedDay) : "Select a day"}</h2>
              <p id={descriptionId} className="text-muted-foreground mt-1 text-sm">{selectedTasks.length} {selectedTasks.length === 1 ? "task" : "tasks"} completed · Philippine time</p>
            </div>
            <form method="dialog">
              <Button type="submit" variant="ghost" size="icon" aria-label="Close completed tasks"><X aria-hidden="true" /></Button>
            </form>
          </div>
          {selectedTasks.length === 0 ? (
            <div className="py-12 text-center">
              <CheckCheck className="text-muted-foreground mx-auto size-9" aria-hidden="true" />
              <p className="mt-4 font-medium">No completed tasks for this day.</p>
              <p className="text-muted-foreground mt-1 text-sm">Pick another date to explore your progress.</p>
            </div>
          ) : (
            <ul className="mt-6 space-y-3">
              {selectedTasks.map((task) => (
                <li key={task.id} className="bg-primary/5 rounded-xl border p-4">
                  <div className="flex items-start gap-3">
                    <Check className="text-primary mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold break-words">{task.title}</h3>
                      <p className="text-muted-foreground mt-1 text-xs">Completed at {new Date(task.completedAt).toLocaleTimeString("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" })}</p>
                      {task.notes && <p className="text-muted-foreground mt-3 text-sm break-words whitespace-pre-wrap">{task.notes}</p>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </dialog>
    </div>
  );
}
