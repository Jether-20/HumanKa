"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createSchedule } from "@/lib/actions/schedules";
import { createScheduleSchema, SCHEDULE_NOTES_MAX, SCHEDULE_TITLE_MAX } from "@/lib/schedule-validation";
import { TaskPriority } from "@/generated/prisma/enums";
import { TASK_PRIORITY_LABELS } from "@/lib/constants/tasks";

export function ScheduleForm({ date, onSuccess }: { date: string; onSuccess?: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  return (
    <form className="bg-card space-y-4 rounded-xl border p-5" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      setError(null);
      setSaved(false);
      const parsed = createScheduleSchema.safeParse(Object.fromEntries(data));
      if (!parsed.success) {
        setError(parsed.error.issues[0].message);
        return;
      }
      startTransition(async () => {
        try {
          const result = await createSchedule(data);
          if (!result.ok) { setError(result.error); return; }
          form.reset();
          setSaved(true);
          onSuccess?.();
        } catch {
          setError("Could not save your schedule. Please try again.");
        }
      });
    }}>
      <h2 className="text-lg font-semibold">Create a schedule</h2>
      <fieldset disabled={pending} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="schedule-title">Title</Label>
          <Input id="schedule-title" name="title" placeholder="What are you planning?" maxLength={SCHEDULE_TITLE_MAX} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="schedule-date">Date</Label>
          <Input id="schedule-date" name="date" type="date" value={date} readOnly />
          <p className="text-muted-foreground text-xs">Use the date picker above to plan another day.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="schedule-time">Time (Philippine time)</Label>
          <Input id="schedule-time" name="time" type="time" step={60} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="schedule-priority">Priority</Label>
          <select id="schedule-priority" name="priority" defaultValue={TaskPriority.MEDIUM}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]">
            {Object.entries(TASK_PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="schedule-notes">Notes (optional)</Label>
          <Textarea id="schedule-notes" name="notes" rows={3} maxLength={SCHEDULE_NOTES_MAX} />
        </div>
        <Button type="submit" disabled={pending} className="w-full">
          {pending && <Loader2 aria-hidden className="animate-spin" />}
          {pending ? "Saving..." : "Create schedule"}
        </Button>
      </fieldset>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {saved && <p role="status" className="text-sm">Schedule created.</p>}
    </form>
  );
}
