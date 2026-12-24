import { z } from "zod";

import { DAILY_LIMIT_MAX, MAX_BOX_MINUTES, MIN_BOX_MINUTES } from "@/lib/time-boxing";

export const PLAN_TITLE_MAX = 200;
export const BRAIN_DUMP_MAX_LINES = 50;

/** One task per line. Blank lines and leading list bullets are dropped. */
export const brainDumpSchema = z.string()
  .transform((text) => text.split(/\r?\n/).map((line) => line.replace(/^\s*[-*•]\s+/, "").trim()).filter(Boolean))
  .pipe(z.array(z.string().max(PLAN_TITLE_MAX, `Keep each task to ${PLAN_TITLE_MAX} characters`))
    .min(1, "Type at least one task")
    .max(BRAIN_DUMP_MAX_LINES, `Add up to ${BRAIN_DUMP_MAX_LINES} tasks at a time`));

export const planAnswerSchema = z.object({
  id: z.uuid("Unknown task"),
  question: z.enum(["dueSoon", "matters"]),
  answer: z.enum(["yes", "no"]).transform((value) => value === "yes"),
});

export const planItemIdSchema = z.object({ id: z.uuid("Unknown task") });
export const timeBoxIdSchema = z.object({ id: z.uuid("Unknown time box") });

export const boxTimerSchema = z.object({ id: z.uuid("Unknown time box"), operation: z.enum(["start", "pause"]) });
export const focusSessionIdSchema = z.object({ id: z.uuid("Unknown session") });

export const dailyLimitSchema = z.object({
  limit: z.coerce.number().int().min(1, "Choose at least 1 task").max(DAILY_LIMIT_MAX, `Choose up to ${DAILY_LIMIT_MAX} tasks`),
});

export const savePlanSchema = z.array(z.object({
  id: z.uuid("Unknown task"),
  start: z.number().int().min(0).max(1439),
  estimate: z.number().int().min(MIN_BOX_MINUTES).max(MAX_BOX_MINUTES).optional(),
  minutes: z.number().int()
    .min(MIN_BOX_MINUTES, `A box needs at least ${MIN_BOX_MINUTES} minutes`)
    .max(MAX_BOX_MINUTES, `A box can be up to ${MAX_BOX_MINUTES} minutes`),
})).min(1, "Choose at least one task")
  .max(DAILY_LIMIT_MAX, `Choose up to ${DAILY_LIMIT_MAX} tasks`)
  .refine((boxes) => new Set(boxes.map((box) => box.id)).size === boxes.length, "A task can only be planned once");
