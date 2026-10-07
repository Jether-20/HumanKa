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
  operation: z.enum(["create", "edit", "archive", "restore", "delete", "complete", "addMilestone", "editMilestone", "deleteMilestone", "completeMilestone", "reopenMilestone", "addTask", "editTask", "deleteTask", "checkTask", "uncheckTask", "start", "pause", "resume", "stop"]),
  goalId: z.uuid().optional(),
  itemId: z.uuid().optional(),
});
