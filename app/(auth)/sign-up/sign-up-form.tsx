"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ChevronLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Form } from "@/components/ui/form";
import { authClient } from "@/lib/auth-client";
import { cn, safeRedirectPath } from "@/lib/utils";
import { signUpSchema, type SignUpValues } from "@/lib/validators";

import { CredentialsStep } from "./credentials-step";
import { IDENTITY_FIELDS, IdentityStep } from "./identity-step";

type Step = 1 | 2;

const TOTAL_STEPS = 2;

const COPY: Record<Step, { title: string; description: string }> = {
  1: {
    title: "Create your account",
    description: "Start tracking your tasks and goals with HumanKa",
  },
  2: {
    title: "Choose your sign-in details",
    description: "You'll use these every time you come back",
  },
};

export function SignUpForm({ callbackUrl }: { callbackUrl?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      username: "",
      firstName: "",
      middleName: "",
      lastName: "",
      birthdate: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const { setFocus } = form;

  // Land the caret on the first field of the step the user just moved to.
  useEffect(() => {
    setFocus(step === 1 ? "firstName" : "username");
  }, [step, setFocus]);

  async function createAccount(values: SignUpValues) {
    setFormError(null);

    const name = [values.firstName, values.middleName, values.lastName]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(" ");

    try {
      const { data, error } = await authClient.signUp.email({
        email: values.email,
        password: values.password,
        name,
        username: values.username.toLowerCase(),
        firstName: values.firstName.trim(),
        middleName: values.middleName?.trim() || undefined,
        lastName: values.lastName.trim(),
        birthdate: new Date(values.birthdate),
      });

      if (error) {
        setFormError(
          error.message ?? "Could not create your account. Please try again."
        );
        return;
      }

      // While email verification is paused (lib/auth.ts) the account is ready,
      // so it goes straight to sign-in; otherwise it waits for its email link.
      router.push(data?.user.emailVerified
        ? `/sign-in${callbackUrl ? `?${new URLSearchParams({ callbackUrl: safeRedirectPath(callbackUrl) })}` : ""}`
        : `/verify-email?${new URLSearchParams({ email: values.email, callbackUrl: safeRedirectPath(callbackUrl) })}`);
      router.refresh();
    } catch {
      setFormError("Registration could not finish. If your account was created, use Resend verification email below.");
    }
  }

  const submitAccount = form.handleSubmit(createAccount, (errors) => {
    // A step-one field can only fail here if it was edited and then left
    // invalid; send the user back so the message is visible.
    if (IDENTITY_FIELDS.some((field) => errors[field])) {
      setStep(1);
    }
  });

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (step === 2) {
      return submitAccount(event);
    }

    event.preventDefault();
    const valid = await form.trigger([...IDENTITY_FIELDS], {
      shouldFocus: true,
    });
    if (valid) {
      setFormError(null);
      setStep(2);
    }
  }

  return (
    <Card>
      <CardHeader className="text-center">
        <div className="flex items-center justify-center gap-2">
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: TOTAL_STEPS }, (_, index) => (
              <span
                key={index}
                className={cn(
                  "h-1 w-6 rounded-full transition-colors",
                  index < step ? "bg-primary" : "bg-muted"
                )}
              />
            ))}
          </span>
          <span className="text-muted-foreground text-xs font-medium">
            Step {step} of {TOTAL_STEPS}
          </span>
        </div>
        <CardTitle className="mt-1 text-2xl">{COPY[step].title}</CardTitle>
        <CardDescription>{COPY[step].description}</CardDescription>
      </CardHeader>

      <CardContent>
        <Form {...form}>
          <form onSubmit={onSubmit} className="grid gap-6" noValidate>
            {step === 1 ? <IdentityStep /> : <CredentialsStep />}

            {formError ? (
              <div className="text-sm" role="alert">
                <p className="text-destructive">{formError}</p>
                <Link className="underline underline-offset-4" href="/verify-email">Resend verification email</Link>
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
              {step === 1 ? (
                <>
                  Continue
                  <ArrowRight />
                </>
              ) : (
                "Create account"
              )}
            </Button>
          </form>
        </Form>
      </CardContent>

      <CardFooter className="justify-center">
        {step === 1 ? (
          <p className="text-muted-foreground text-sm">
            Already have an account?{" "}
            <Link
              href="/sign-in"
              className="text-foreground font-medium underline underline-offset-4"
            >
              Sign in
            </Link>
          </p>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => {
              setFormError(null);
              setStep(1);
            }}
          >
            <ChevronLeft />
            Back to your details
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
