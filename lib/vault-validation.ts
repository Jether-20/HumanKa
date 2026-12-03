import { z } from "zod";

export const vaultPasswordSchema = z.string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Use 128 characters or fewer.");

export const newVaultPasswordSchema = z.object({
  password: vaultPasswordSchema,
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match.", path: ["confirmPassword"],
});

export const vaultEntrySchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(200, "Use 200 characters or fewer."),
  // Content keeps its own whitespace (codes, addresses); it only must not be blank.
  content: z.string()
    .refine((value) => value.trim().length > 0, "Enter the confidential information.")
    .refine((value) => value.length <= 10000, "Use 10,000 characters or fewer."),
});

export const vaultCommandSchema = z.object({
  operation: z.enum(["setup", "unlock", "lock", "touch", "create", "edit", "delete", "changePassword", "requestReset", "completeReset"]),
  entryId: z.uuid().optional(),
  token: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
