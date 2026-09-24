"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createSchedule, updateSchedule } from "@/lib/actions/schedules";
import { createScheduleSchema, updateScheduleSchema, SCHEDULE_NOTES_MAX, SCHEDULE_TITLE_MAX } from "@/lib/schedule-validation";
import { TaskPriority } from "@/generated/prisma/enums";
import { BOARD_COLUMNS, TASK_PRIORITY_LABELS } from "@/lib/constants/tasks";
import { calendarDayKey } from "@/lib/calendar";
import type { ScheduleCalendarItem } from "./schedule-week";

export function ScheduleForm({ date, schedule, onSuccess }: { date: string; schedule?: ScheduleCalendarItem; onSuccess?: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [startDate, setStartDate] = useState(schedule?.date ?? date);
  const [startTime, setStartTime] = useState(schedule?.time ?? "");
  // New schedules use one day. Preserve an existing range when only editing
  // its details so removing the field does not silently shorten older plans.
  const endDate = schedule && startDate === schedule.date ? schedule.endDate : startDate;
  const today = calendarDayKey(new Date());

  return (
    <form className="bg-card space-y-4 rounded-xl border p-5" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      setError(null);
      setSaved(false);
      const parsed = (schedule ? updateScheduleSchema : createScheduleSchema).safeParse(Object.fromEntries(data));
      if (!parsed.success) {
        setError(parsed.error.issues[0].message);
        return;
      }
      startTransition(async () => {
        try {
          const result = await (schedule ? updateSchedule(data) : createSchedule(data));
          if (!result.ok) { setError(result.error); return; }
          form.reset();
          setSaved(true);
          onSuccess?.();
        } catch {
          setError("Could not save your schedule. Please try again.");
        }
      });
    }}>
      <h2 className="pr-10 text-lg font-semibold">{schedule ? "Edit schedule" : "Create a schedule"}</h2>
      {schedule && <input type="hidden" name="id" value={schedule.id} />}
      <input type="hidden" name="endDate" value={endDate} />
      <fieldset disabled={pending} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="schedule-title">Title</Label>
          <Input id="schedule-title" name="title" defaultValue={schedule?.title} placeholder="What are you planning?" maxLength={SCHEDULE_TITLE_MAX} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="schedule-date">Date</Label>
          <Input id="schedule-date" name="date" type="date" min={schedule && schedule.date < today ? schedule.date : today} value={startDate} required onChange={(event) => {
            const value = event.target.value;
            setStartDate(value);
          }} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="schedule-time">Start time</Label>
            <Input id="schedule-time" name="time" type="time" className="relative pr-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:top-1/2 [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:-translate-y-1/2" value={startTime} onChange={(event) => setStartTime(event.target.value)} step={60} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="schedule-end-time">End time</Label>
            <Input id="schedule-end-time" name="endTime" type="time" className="relative pr-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:top-1/2 [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:-translate-y-1/2" defaultValue={schedule?.endTime ?? ""} min={startTime || undefined} step={60} required />
          </div>
          <p className="text-muted-foreground text-xs sm:col-span-2">Philippine time (UTC+8)</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="schedule-status">Status</Label>
          <select id="schedule-status" name="status" defaultValue={schedule?.status ?? "TODO"}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]">
            {BOARD_COLUMNS.map(({ status, label }) => <option key={status} value={status}>{label}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="schedule-priority">Priority</Label>
          <select id="schedule-priority" name="priority" defaultValue={schedule?.priority ?? TaskPriority.MEDIUM}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]">
            {Object.entries(TASK_PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="schedule-notes">Notes (optional)</Label>
          <Textarea id="schedule-notes" name="notes" defaultValue={schedule?.notes ?? ""} rows={3} maxLength={SCHEDULE_NOTES_MAX} />
        </div>
        <Button type="submit" disabled={pending} className="w-full">
          {pending && <Loader2 aria-hidden className="animate-spin" />}
          {pending ? "Saving..." : schedule ? "Save changes" : "Create schedule"}
        </Button>
      </fieldset>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {saved && <p role="status" className="text-sm">{schedule ? "Schedule updated." : "Schedule created."}</p>}
    </form>
  );
}
