"use client";

import { useId } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TaskPriority } from "@/generated/prisma/enums";
import { calendarDayKey } from "@/lib/calendar";
import {
  TASK_PRIORITY_LABELS,
  TASK_NOTES_MAX,
  TASK_TIME_OPTIONS,
  TASK_TITLE_MAX,
} from "@/lib/constants/tasks";

export type TaskFieldDefaults = {
  title?: string;
  notes?: string;
  dueDate?: string;
  dueTime?: string;
  priority?: TaskPriority;
};

function todayInputValue() {
  return calendarDayKey(new Date());
}

/**
 * The editable fields, shared by the create and edit forms so the two can
 * never drift apart. The limits come from the same constants the Zod schema
 * uses, so the browser stops what the server would reject anyway.
 */
export function TaskFields({
  defaults = {},
}: {
  defaults?: TaskFieldDefaults;
}) {
  const id = useId();

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          name="title"
          required
          maxLength={TASK_TITLE_MAX}
          defaultValue={defaults.title}
          placeholder="Draft Q3 report"
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`${id}-notes`}>Notes</Label>
        <Textarea
          id={`${id}-notes`}
          name="notes"
          rows={3}
          maxLength={TASK_NOTES_MAX}
          defaultValue={defaults.notes}
          placeholder="Optional"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-dueDate`}>Due date</Label>
          <Input
            id={`${id}-dueDate`}
            name="dueDate"
            type="date"
            // An unfinished task may keep its past date.
            min={defaults.dueDate && defaults.dueDate < todayInputValue() ? defaults.dueDate : todayInputValue()}
            defaultValue={defaults.dueDate ?? todayInputValue()}
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor={`${id}-dueTime`}>Time</Label>
          <select
            id={`${id}-dueTime`}
            name="dueTime"
            defaultValue={defaults.dueTime ?? ""}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
          >
            <option value="">No time</option>
            {TASK_TIME_OPTIONS.map((time) => (
              <option key={time.value} value={time.value}>
                {time.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`${id}-priority`}>Priority</Label>
        <select
          id={`${id}-priority`}
          name="priority"
          defaultValue={defaults.priority ?? TaskPriority.MEDIUM}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
        >
          {Object.entries(TASK_PRIORITY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
