"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mutateVault } from "@/lib/actions/vault";

export function ResetVaultForm({ token }: { token: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("operation", "completeReset");
    form.set("token", token);
    setError("");
    startTransition(async () => {
      try {
        const result = await mutateVault(form);
        if (!result.ok) { setError(result.error); return; }
        router.replace("/user/confidential");
      } catch { setError("Could not connect. Please try again."); }
    });
  }

  return (
    <div className="mx-auto max-w-md space-y-6 pt-6">
      <div className="text-center">
        <KeyRound className="mx-auto mb-4 size-10 text-primary" />
        <h1 className="text-2xl font-semibold tracking-tight">Reset vault password</h1>
        <p className="mt-2 text-sm text-muted-foreground">Choose a new vault password. Your saved entries are kept.</p>
      </div>
      {!/^[a-f0-9]{64}$/.test(token) ? (
        <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-center text-sm text-destructive">
          This reset link is invalid. <Link href="/user/confidential" className="underline">Request a new one from the vault.</Link>
        </p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border bg-card p-6">
          <label className="block space-y-2 text-sm font-medium">
            <span>New vault password</span>
            <Input name="password" type="password" required minLength={8} maxLength={128} autoFocus autoComplete="new-password" />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            <span>Confirm new vault password</span>
            <Input name="confirmPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>{pending ? "Saving…" : "Reset password"}</Button>
        </form>
      )}
    </div>
  );
}
