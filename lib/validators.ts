import { z } from "zod";
import { calendarDayKey } from "@/lib/calendar";

import type { TaskEventType } from "@/generated/prisma/enums";
import { TaskPriority, TaskStatus } from "@/generated/prisma/enums";
import {
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
} from "@/lib/constants/tasks";
import { TIMER_MAX_MINUTES } from "@/lib/task-timer";

export const USERNAME_REGEX = /^[a-z0-9_]+$/;
export const MIN_AGE = 13;

/** Whole years elapsed since `birthdate`, as of today. */
export function ageFromBirthdate(birthdate: Date): number {
  const today = new Date();
  let age = today.getFullYear() - birthdate.getFullYear();
  const monthDelta = today.getMonth() - birthdate.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < birthdate.getDate())) {
    age -= 1;
  }
  return age;
}

/**
 * Every birthdate rule lives on the field itself (rather than in an object-level
 * `.refine`) so the sign-up wizard can validate the date of birth on its own
 * step, before the credential fields exist. Each rule waves through unparseable
 * input so a blank or malformed date reports one message, not three.
 */
const birthdateField = z
  .string()
  .min(1, "Date of birth is required")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid date")
  .refine(
    (value) =>
      Number.isNaN(Date.parse(value)) || new Date(value) <= new Date(),
    "Date of birth cannot be in the future"
  )
  .refine(
    (value) =>
      Number.isNaN(Date.parse(value)) ||
      ageFromBirthdate(new Date(value)) >= MIN_AGE,
    `You must be at least ${MIN_AGE} years old`
  );

export const signUpSchema = z
  .object({
    username: z
      .string()
      .min(3, "Username must be at least 3 characters")
      .max(30, "Username must be at most 30 characters")
      .regex(
        USERNAME_REGEX,
        "Use lowercase letters, numbers and underscores only"
      ),
    firstName: z.string().trim().min(1, "First name is required"),
    middleName: z.string().trim().optional(),
    lastName: z.string().trim().min(1, "Last name is required"),
    birthdate: birthdateField,
    email: z.email("Enter a valid email address"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type SignUpValues = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your username or email"),
  password: z.string().min(1, "Enter your password"),
});

export type SignInValues = z.infer<typeof signInSchema>;

/** Roles a User can hold. `role` is server-controlled (see lib/auth.ts). */
export const userRoleSchema = z.enum(["user", "admin"]);
export type UserRole = z.infer<typeof userRoleSchema>;

/**
 * Mirrors the Prisma `User` model (prisma/schema.prisma). Represents a
 * persisted user record as returned by the Prisma client — dates are `Date`
 * objects and `String?` columns are `null` when unset. Reuses the sign-up
 * constants above so field rules stay in one place.
 */
export const userSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.email(),
  emailVerified: z.boolean(),
  image: z.url().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  // Normalized, lowercase handle (unique). `displayUsername` keeps original case.
  username: z
    .string()
    .min(3)
    .max(30)
    .regex(USERNAME_REGEX)
    .nullable(),
  displayUsername: z.string().nullable(),
  firstName: z.string().trim().min(1),
  middleName: z.string().trim().nullable(),
  lastName: z.string().trim().min(1),
  birthdate: z
    .date()
    .refine((value) => value <= new Date(), "Birthdate cannot be in the future"),
  role: userRoleSchema,
});

export type User = z.infer<typeof userSchema>;

/* -------------------------------------------------------------------------- */
/*                                 Task board                                  */
/* -------------------------------------------------------------------------- */

export const taskStatusSchema = z.enum(TaskStatus);
// MISSED is history from when midnight closed open tasks. Nothing assigns it now.
export const editableTaskStatusSchema = z.enum(["TODO", "IN_PROGRESS", "COMPLETED"]);
export const taskPrioritySchema = z.enum(TaskPriority);
export const taskIdSchema = z.uuid("Unknown task");

/**
 * Form fields arrive as strings, so each optional field collapses an empty
 * string to `null` before it is checked. Keeping that in the schema means the
 * server actions never hand-parse a `FormData` value.
 */
const optionalTrimmed = z
  .string()
  .trim()
  .transform((value) => (value.length > 0 ? value : null));

/**
 * `Task.dueDate` is a Postgres `DATE`, so the day must not be allowed to shift
 * with the server's timezone. Anchoring the parsed value at UTC midnight keeps
 * "Aug 20" as Aug 20 wherever this runs.
 */
const optionalDateField = optionalTrimmed
  .refine(
    (value) => value === null || z.iso.date().safeParse(value).success,
    "Enter a valid date"
  )
  .transform((value) =>
    value === null ? null : new Date(`${value.slice(0, 10)}T00:00:00.000Z`)
  );

const optionalDueDateField = optionalDateField.refine(
  (value) => value === null || value.toISOString().slice(0, 10) >= calendarDayKey(new Date()),
  "Due date cannot be in the past"
);

const optionalDueTimeField = optionalTrimmed.refine(
  (value) => value === null || /^(?:[01]\d|2[0-3]):(?:00|30)$/.test(value),
  "Select a valid time"
);

/** The editable surface of a task — shared by create and update. */
export const taskInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(TASK_TITLE_MAX, `Title must be at most ${TASK_TITLE_MAX} characters`),
  notes: optionalTrimmed.refine(
    (value) => value === null || value.length <= TASK_NOTES_MAX,
    `Notes must be at most ${TASK_NOTES_MAX} characters`
  ),
  dueDate: optionalDueDateField,
  dueTime: optionalDueTimeField,
  priority: taskPrioritySchema,
});

export type TaskInput = z.infer<typeof taskInputSchema>;

export const createTaskSchema = taskInputSchema;
// updateTask checks the date itself: an unfinished task may keep its past one.
export const updateTaskSchema = taskInputSchema.extend({ id: taskIdSchema, dueDate: optionalDateField });
export const moveTaskSchema = z.object({
  id: taskIdSchema,
  status: editableTaskStatusSchema,
});
/** Without minutes, the timer counts up. */
export const taskTimerSchema = z.object({
  id: taskIdSchema,
  operation: z.enum(["start", "continue", "set", "pause"]),
  minutes: z.coerce.number({ error: "Enter minutes." }).int("Use whole minutes.")
    .min(1, "Use at least 1 minute.").max(TIMER_MAX_MINUTES, `Use up to ${TIMER_MAX_MINUTES} minutes.`).optional(),
});
export const archiveTaskSchema = z.object({ id: taskIdSchema });
export const restoreTaskSchema = z.object({ id: taskIdSchema });
export const continueTaskSchema = z.object({ id: taskIdSchema });

/**
 * The payload shape for each event type. `TaskEvent.payload` is a JSON column,
 * so this is the only thing standing between the log and untyped soup — writes
 * go through `TaskEventInput` below, which pairs each type with its own payload.
 *
 * Note what NOTES_CHANGED does not store: the note text. The log records that
 * the notes changed and by how much, while the current text stays on the task.
 * Copying note bodies into an append-only table would mean a user could never
 * actually erase something they wrote.
 */
export const taskEventPayloadSchemas = {
  CREATED: z.object({
    title: z.string(),
    status: taskStatusSchema,
    priority: taskPrioritySchema,
  }),
  MOVED: z.object({ from: taskStatusSchema, to: taskStatusSchema }),
  RENAMED: z.object({ from: z.string(), to: z.string() }),
  NOTES_CHANGED: z.object({ fromLength: z.number(), toLength: z.number() }),
  DUE_DATE_CHANGED: z.object({
    from: z.string().nullable(),
    to: z.string().nullable(),
    fromStartDate: z.string().optional(),
    toStartDate: z.string().optional(),
  }),
  ESTIMATE_CHANGED: z.object({
    from: z.number().nullable(),
    to: z.number().nullable(),
  }),
  DUE_TIME_CHANGED: z.object({
    from: z.string().nullable(),
    to: z.string().nullable(),
    fromEndTime: z.string().nullable().optional(),
    toEndTime: z.string().optional(),
  }),
  PRIORITY_CHANGED: z.object({
    from: taskPrioritySchema,
    to: taskPrioritySchema,
  }),
  ARCHIVED: z.object({ status: taskStatusSchema }),
  RESTORED: z.object({ status: taskStatusSchema }),
} as const;

/**
 * A type paired with the payload that type requires. Writing an event with a
 * payload belonging to a different type is a compile error rather than a row
 * nobody can read back.
 */
export type TaskEventInput = {
  [K in TaskEventType]: {
    type: K;
    payload: z.infer<(typeof taskEventPayloadSchemas)[K]>;
  };
}[TaskEventType];
