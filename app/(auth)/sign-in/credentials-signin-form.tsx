"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient } from "@/lib/auth-client";
import { homePathForRole, safeRedirectPath } from "@/lib/utils";
import { signInSchema, type SignInValues } from "@/lib/validators";

export function CredentialsSignInForm({
  callbackUrl,
}: {
  callbackUrl?: string;
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [verificationUrl, setVerificationUrl] = useState<string | null>(null);

  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { identifier: "", password: "" },
  });

  async function onSubmit(values: SignInValues) {
    setFormError(null);
    setVerificationUrl(null);
    const isEmail = values.identifier.includes("@");

    try {
      const { data, error } = isEmail
        ? await authClient.signIn.email({
            email: values.identifier,
            password: values.password,
          })
        : await authClient.signIn.username({
            username: values.identifier.toLowerCase(),
            password: values.password,
          });

      if (error) {
        if (error.code === "EMAIL_NOT_VERIFIED") {
          const params = new URLSearchParams({ callbackUrl: safeRedirectPath(callbackUrl) });
          if (isEmail) params.set("email", values.identifier);
          setVerificationUrl(`/verify-email?${params}`);
        }
        setFormError(
          error.message ?? "Invalid credentials. Please try again."
        );
        return;
      }

      router.push(
        safeRedirectPath(callbackUrl, homePathForRole(data?.user.role))
      );
      router.refresh();
    } catch {
      setFormError("Something went wrong. Please try again.");
    }
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="grid gap-4"
        noValidate
      >
        <FormField
          control={form.control}
          name="identifier"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Username or email</FormLabel>
              <FormControl>
                <Input
                  autoComplete="username"
                  placeholder="jane_doe or jane@example.com"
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
              <FormLabel>Password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="current-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {formError ? (
          <div className="text-sm" role="alert">
            <p className="text-destructive">{formError}</p>
            {verificationUrl && (
              <Link className="underline underline-offset-4" href={verificationUrl}>
                Resend verification email
              </Link>
            )}
          </div>
        ) : null}

        <Button
          type="submit"
          className="w-full"
          disabled={form.formState.isSubmitting}
        >
          {form.formState.isSubmitting ? (
            <Loader2 className="animate-spin" />
          ) : null}
          Sign in
        </Button>
      </form>
    </Form>
  );
}
