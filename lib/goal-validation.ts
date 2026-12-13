import { z } from "zod";

export const goalTitleSchema = z.string().trim().min(1, "Enter a title.").max(200, "Use 200 characters or fewer.");
export const goalInputSchema = z.object({
  title: goalTitleSchema,
  description: z.string().trim().min(1, "Enter a description.").max(10000, "Use 10,000 characters or fewer."),
  startDate: z.iso.date(),
  targetDate: z.union([z.iso.date(), z.literal("")]),
}).refine((data) => !data.targetDate || data.targetDate >= data.startDate, {
  message: "Target date must be on or after the start date.", path: ["targetDate"],
});

export const goalCommandSchema = z.object({
  operation: z.enum(["create", "edit", "archive", "restore", "delete", "complete", "addMilestone", "editMilestone", "deleteMilestone", "completeMilestone", "reopenMilestone", "addTask", "editTask", "deleteTask", "checkTask", "uncheckTask", "start", "pause", "resume", "stop", "verifyFocus", "setFocusGoal"]),
  goalId: z.uuid().optional(),
  itemId: z.uuid().optional(),
});

/** A yearly focus target in whole hours; 0 clears it. 8,784 is every hour of a leap year. */
export const focusGoalSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  hours: z.coerce.number({ error: "Enter a number of hours." }).int("Use whole hours.").min(0, "Use 0 or more hours.").max(8784, "A year has at most 8,784 hours."),
});

/**
 * How much reserved idle time to count: all of it, none of it, or a custom
 * session total. The server clamps a custom total to what was recorded.
 */
export const focusVerifySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.enum(["all", "none"]) }),
  z.object({
    mode: z.literal("custom"),
    hours: z.coerce.number({ error: "Enter hours." }).int("Use whole hours.").min(0, "Use 0 or more hours.").max(10_000),
    minutes: z.coerce.number({ error: "Enter minutes." }).int("Use whole minutes.").min(0, "Use 0 to 59 minutes.").max(59, "Use 0 to 59 minutes."),
  }),
]);
