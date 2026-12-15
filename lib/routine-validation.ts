import { z } from "zod";

export const ROUTINE_TITLE_MAX = 200;
const routineTimeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Choose a valid time");

// FormData sends each checked weekday as its own "days" entry; callers pass
// formData.getAll("days").
const routineFields = z.object({
  title: z.string().trim().min(1, "Title is required").max(ROUTINE_TITLE_MAX),
  startTime: routineTimeSchema,
  endTime: routineTimeSchema,
  days: z.array(z.coerce.number().int().min(0).max(6))
    .min(1, "Choose at least one day")
    .transform((days) => [...new Set(days)].sort()),
});

// An end time earlier than the start is allowed: it runs past midnight.
export const createRoutineItemSchema = routineFields.refine(
  (value) => value.endTime !== value.startTime,
  { message: "End time must differ from start time", path: ["endTime"] }
);

export const updateRoutineItemSchema = routineFields.extend({
  id: z.uuid("Unknown routine item"),
}).refine(
  (value) => value.endTime !== value.startTime,
  { message: "End time must differ from start time", path: ["endTime"] }
);

export const deleteRoutineItemSchema = z.object({ id: z.uuid("Unknown routine item") });
