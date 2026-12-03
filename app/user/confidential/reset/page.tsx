import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getSession } from "@/lib/session";
import { ResetVaultForm } from "./reset-form";

export const metadata: Metadata = { title: "Reset vault password" };

export default async function ResetVaultPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");
  const token = (await searchParams).token;
  // The token is checked, and claimed, only when the new password is submitted.
  return <ResetVaultForm token={typeof token === "string" ? token : ""} />;
}
