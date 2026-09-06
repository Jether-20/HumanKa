"use client";

import { useId } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TaskPriority } from "@/generated/prisma/enums";
import {
  TASK_PRIORITY_LABELS,
  TASK_ESTIMATE_MAX_MINUTES,
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
} from "@/lib/constants/tasks";

export type TaskFieldDefaults = {
  title?: string;
  notes?: string;
  dueDate?: string;
  estimateMinutes?: string;
  priority?: TaskPriority;
};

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
            defaultValue={defaults.dueDate}
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor={`${id}-estimate`}>Estimate</Label>
          <Input
            id={`${id}-estimate`}
            name="estimateMinutes"
            type="number"
            inputMode="numeric"
            min={1}
            max={TASK_ESTIMATE_MAX_MINUTES}
            step={5}
            defaultValue={defaults.estimateMinutes}
            placeholder="90"
            aria-describedby={`${id}-estimate-hint`}
          />
          <p
            id={`${id}-estimate-hint`}
            className="text-muted-foreground text-xs"
          >
            In minutes. 90 is an hour and a half.
          </p>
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
