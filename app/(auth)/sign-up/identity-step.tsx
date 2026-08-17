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
import { MIN_AGE, type SignUpValues } from "@/lib/validators";

/** Fields this step owns — the wizard validates exactly these before advancing. */
export const IDENTITY_FIELDS = [
  "firstName",
  "middleName",
  "lastName",
  "birthdate",
] as const satisfies readonly (keyof SignUpValues)[];

export function IdentityStep() {
  const form = useFormContext<SignUpValues>();

  return (
    <div className="grid gap-5">
      <FormField
        control={form.control}
        name="firstName"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="gap-1">
              First name
              <FormRequiredMark />
            </FormLabel>
            <FormControl>
              <Input autoComplete="given-name" required {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="middleName"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="gap-1.5">
              Middle name
              <span className="text-muted-foreground text-xs font-normal">
                Optional
              </span>
            </FormLabel>
            <FormControl>
              <Input autoComplete="additional-name" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="lastName"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="gap-1">
              Last name
              <FormRequiredMark />
            </FormLabel>
            <FormControl>
              <Input autoComplete="family-name" required {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="birthdate"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="gap-1">
              Date of birth
              <FormRequiredMark />
            </FormLabel>
            <FormControl>
              {/* Narrower than the name fields: the width hints at the input. */}
              <Input
                type="date"
                autoComplete="bday"
                required
                className="max-w-[13rem]"
                {...field}
              />
            </FormControl>
            <FormDescription>
              You need to be at least {MIN_AGE} years old to use HumanKa.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}
