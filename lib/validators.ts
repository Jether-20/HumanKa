import { z } from "zod";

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
