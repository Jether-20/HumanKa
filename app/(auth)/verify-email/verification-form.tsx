"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { safeRedirectPath } from "@/lib/utils";

export function VerificationForm({ email: initialEmail, invalid, verified, callbackUrl }: {
  email: string; invalid: boolean; verified: boolean; callbackUrl?: string;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function resend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");
    try {
      const result = await authClient.sendVerificationEmail({ email, callbackURL: "/verify-email" });
      if (result.error) {
        setError(result.error.status === 429 ? "Too many requests. Wait a minute and try again." : result.error.code === "EMAIL_DELIVERY_UNAVAILABLE" ? "Email verification is temporarily unavailable. Please try again later." : "Could not send the email. Please try again.");
      } else {
        setMessage("If this email belongs to an unverified account, a verification link has been sent. Check your inbox and spam folder.");
      }
    } catch {
      setError("Could not send the email. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return <Card>
    <CardHeader className="text-center">
      <CardTitle className="text-2xl">{verified && !invalid ? "Email verified" : "Verify your email"}</CardTitle>
      <CardDescription>
        {verified && !invalid ? "You can now sign in to HumanKa." : "Check your inbox for a verification link. You must verify your email before signing in. Each link expires in 3 minutes and can be used once."}
      </CardDescription>
    </CardHeader>
    <CardContent className="grid gap-4">
      {invalid && <p role="alert" className="text-destructive text-sm">This link is invalid, expired, or already used. Request a new link, or sign in if you already verified your email.</p>}
      {(!verified || invalid) && <form onSubmit={resend} className="grid gap-4">
        <label htmlFor="verification-email" className="text-sm font-medium">Registered email</label>
        <Input id="verification-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Resend verification email"}</Button>
      </form>}
      {message && <p role="status" className="text-sm">{message}</p>}
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      <Link className="text-center text-sm underline underline-offset-4" href={`/sign-in?${new URLSearchParams({ callbackUrl: safeRedirectPath(callbackUrl) })}`}>Back to sign in</Link>
    </CardContent>
  </Card>;
}
