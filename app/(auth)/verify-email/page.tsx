import type { Metadata } from "next";
import { VerificationForm } from "./verification-form";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyEmailPage({ searchParams }: {
  searchParams: Promise<{ email?: string; error?: string; verified?: string; callbackUrl?: string }>;
}) {
  const params = await searchParams;
  return <VerificationForm email={params.email ?? ""} invalid={Boolean(params.error)} verified={params.verified === "1"} callbackUrl={params.callbackUrl} />;
}
