import { z } from "zod";
import { calendarDayKey } from "@/lib/calendar";
import { TaskPriority } from "@/generated/prisma/enums";

export const SCHEDULE_TITLE_MAX = 200;
export const SCHEDULE_NOTES_MAX = 5000;

export const scheduleDateSchema = z.iso.date("Choose a valid date").refine(
  (date) => date >= "1000-01-01",
  "Choose a year from 1000 to 9999"
);

export const createScheduleSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(SCHEDULE_TITLE_MAX),
  notes: z.string().trim().max(SCHEDULE_NOTES_MAX)
    .transform((value) => value || null),
  date: scheduleDateSchema.refine(
    (date) => date >= calendarDayKey(new Date()),
    "You can only add schedules from today onwards"
  ),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Choose a valid time"),
  priority: z.enum(TaskPriority).default(TaskPriority.MEDIUM),
});

/** Mirrors the persisted Prisma Schedule, including its date-only column. */
export const scheduleSchema = createScheduleSchema.extend({
  id: z.uuid(),
  userId: z.uuid(),
  notes: z.string().max(SCHEDULE_NOTES_MAX).nullable(),
  date: z.date(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
