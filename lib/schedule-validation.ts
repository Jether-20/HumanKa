import { z } from "zod";
import { calendarDayKey } from "@/lib/calendar";
import { TaskPriority } from "@/generated/prisma/enums";
import { editableTaskStatusSchema } from "@/lib/validators";

export const SCHEDULE_TITLE_MAX = 200;
export const SCHEDULE_NOTES_MAX = 5000;
const scheduleTimeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Choose a valid time");

export const scheduleDateSchema = z.iso.date("Choose a valid date").refine(
  (date) => date >= "1000-01-01",
  "Choose a year from 1000 to 9999"
);

const scheduleFields = z.object({
  title: z.string().trim().min(1, "Title is required").max(SCHEDULE_TITLE_MAX),
  notes: z.string().trim().max(SCHEDULE_NOTES_MAX)
    .transform((value) => value || null),
  date: scheduleDateSchema.refine(
    (date) => date >= calendarDayKey(new Date()),
    "You can only add schedules from today onwards"
  ),
  endDate: scheduleDateSchema,
  time: scheduleTimeSchema,
  endTime: scheduleTimeSchema,
  priority: z.enum(TaskPriority).default(TaskPriority.MEDIUM),
  status: editableTaskStatusSchema.default("TODO"),
});

export const createScheduleSchema = scheduleFields.refine(
  (value) => value.endDate >= value.date,
  { message: "End date must be on or after the start date", path: ["endDate"] }
).refine((value) => value.endTime > value.time, {
  message: "End time must be after start time", path: ["endTime"],
});

// An ongoing schedule may have started before today. The action allows keeping
// that original date, while rejecting a new start date in the past.
export const updateScheduleSchema = scheduleFields.extend({
  id: z.uuid("Unknown schedule"),
  date: scheduleDateSchema,
}).refine((value) => value.endDate >= value.date, {
  message: "End date must be on or after the start date", path: ["endDate"],
}).refine((value) => value.endTime > value.time, {
  message: "End time must be after start time", path: ["endTime"],
});

export const deleteScheduleSchema = z.object({ id: z.uuid("Unknown schedule") });

/** Mirrors the persisted Schedule; status and end date belong to its task. */
export const scheduleSchema = scheduleFields.omit({ endDate: true, status: true }).extend({
  id: z.uuid(),
  taskId: z.uuid(),
  userId: z.uuid(),
  notes: z.string().max(SCHEDULE_NOTES_MAX).nullable(),
  date: z.date(),
  endTime: scheduleTimeSchema.nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
