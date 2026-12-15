"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createRoutineItem, updateRoutineItem } from "@/lib/actions/routine";
import { ROUTINE_WEEKDAYS, type RoutineBlock } from "@/lib/routine";
import { createRoutineItemSchema, updateRoutineItemSchema, ROUTINE_TITLE_MAX } from "@/lib/routine-validation";
import { cn } from "@/lib/utils";

const PRESETS = [
  { label: "Weekdays", days: [1, 2, 3, 4, 5] },
  { label: "Weekend", days: [6, 0] },
  { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
] as const;

const timeInputClass = "relative pr-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:top-1/2 [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:-translate-y-1/2";

export function RoutineForm({ day, block, onSuccess }: { day: number; block?: RoutineBlock; onSuccess?: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // A new block starts on the day being viewed; presets fill in the rest.
  const [days, setDays] = useState<number[]>(block?.days ?? [day]);
  const toggle = (value: number) =>
    setDays((current) => (current.includes(value) ? current.filter((item) => item !== value) : [...current, value]));

  return (
    <form className="bg-card space-y-4 rounded-xl border p-5" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      setError(null);
      const input = { ...Object.fromEntries(data), days: data.getAll("days") };
      const parsed = (block ? updateRoutineItemSchema : createRoutineItemSchema).safeParse(input);
      if (!parsed.success) {
        setError(parsed.error.issues[0].message);
        return;
      }
      startTransition(async () => {
        try {
          const result = await (block ? updateRoutineItem(data) : createRoutineItem(data));
          if (!result.ok) { setError(result.error); return; }
          onSuccess?.();
        } catch {
          setError("Could not save your routine. Please try again.");
        }
      });
    }}>
      <h2 className="pr-10 text-lg font-semibold">{block ? "Edit routine block" : "Add routine block"}</h2>
      {block && <input type="hidden" name="id" value={block.id} />}
      <fieldset disabled={pending} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="routine-title">Title</Label>
          <Input id="routine-title" name="title" defaultValue={block?.title} placeholder="Wake up, breakfast, work, sleep..." maxLength={ROUTINE_TITLE_MAX} required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="routine-start">Start time</Label>
            <Input id="routine-start" name="startTime" type="time" className={timeInputClass} defaultValue={block?.startTime} step={60} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="routine-end">End time</Label>
            <Input id="routine-end" name="endTime" type="time" className={timeInputClass} defaultValue={block?.endTime} step={60} required />
          </div>
          <p className="text-muted-foreground text-xs sm:col-span-2">Philippine time (UTC+8). An end time earlier than the start runs into the next day, like sleep.</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Repeats on</legend>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <Button key={preset.label} type="button" variant="outline" size="sm" onClick={() => setDays([...preset.days])}>
                {preset.label}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {ROUTINE_WEEKDAYS.map((weekday) => {
              const checked = days.includes(weekday.value);
              return (
                <label key={weekday.value} className={cn(
                  "flex cursor-pointer items-center justify-center rounded-md border py-2 text-xs font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
                  checked ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent"
                )}>
                  <input type="checkbox" name="days" value={weekday.value} checked={checked} onChange={() => toggle(weekday.value)} className="sr-only" />
                  {weekday.short}
                </label>
              );
            })}
          </div>
        </fieldset>
        <Button type="submit" disabled={pending} className="w-full">
          {pending && <Loader2 aria-hidden className="animate-spin" />}
          {pending ? "Saving..." : block ? "Save changes" : "Add block"}
        </Button>
      </fieldset>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    </form>
  );
}
