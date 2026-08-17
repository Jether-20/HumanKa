"use client";

import { useFormContext } from "react-hook-form";

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormRequiredMark,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { type SignUpValues } from "@/lib/validators";

/** Fields this step owns. */
export const CREDENTIAL_FIELDS = [
  "username",
  "email",
  "password",
  "confirmPassword",
] as const satisfies readonly (keyof SignUpValues)[];

export function CredentialsStep() {
  const form = useFormContext<SignUpValues>();

  return (
    <div className="grid gap-5">
      <FormField
        control={form.control}
        name="username"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="gap-1">
              Username
              <FormRequiredMark />
            </FormLabel>
            <FormControl>
              <Input
                autoComplete="username"
                placeholder="chez_code"
                required
                {...field}
              />
            </FormControl>
            <FormDescription>
              Lowercase letters, numbers and underscores only.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="gap-1">
              Email
              <FormRequiredMark />
            </FormLabel>
            <FormControl>
              <Input
                type="email"
                autoComplete="email"
                placeholder="korasel@example.com"
                required
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="password"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="gap-1">
              Password
              <FormRequiredMark />
            </FormLabel>
            <FormControl>
              <PasswordInput autoComplete="new-password" required {...field} />
            </FormControl>
            <FormDescription>At least 8 characters.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="confirmPassword"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="gap-1">
              Confirm password
              <FormRequiredMark />
            </FormLabel>
            <FormControl>
              <PasswordInput autoComplete="new-password" required {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}
