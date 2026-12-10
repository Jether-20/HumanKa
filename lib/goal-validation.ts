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
  operation: z.enum(["create", "edit", "archive", "restore", "delete", "complete", "addMilestone", "editMilestone", "deleteMilestone", "completeMilestone", "reopenMilestone", "addTask", "editTask", "deleteTask", "checkTask", "uncheckTask", "start", "pause", "resume", "stop", "setFocusGoal"]),
  goalId: z.uuid().optional(),
  itemId: z.uuid().optional(),
});

/** A yearly focus target in whole hours; 0 clears it. 8,784 is every hour of a leap year. */
export const focusGoalSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  hours: z.coerce.number({ error: "Enter a number of hours." }).int("Use whole hours.").min(0, "Use 0 or more hours.").max(8784, "A year has at most 8,784 hours."),
});
