import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { prisma } from "@/db/prisma";
import { getSession } from "@/lib/session";
import { openEntries, unlockedKey, VAULT_COOKIE } from "@/lib/vault";
import { ConfidentialVault } from "./confidential-vault";

export const metadata: Metadata = { title: "Confidential" };

export default async function ConfidentialPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");
  const userId = session.user.id;
  // Same request-time clock as the Goals page.
  const now = new Date().getTime();
  const key = unlockedKey((await cookies()).get(VAULT_COOKIE)?.value, { userId, sessionId: session.session.id }, now);
  // Independent reads: entries are fetched only with a valid unlock, in parallel.
  const [vault, rows] = await Promise.all([
    prisma.vault.findUnique({ where: { userId }, select: { lockedUntil: true } }),
    key ? prisma.confidentialEntry.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { id: true, payload: true, createdAt: true, updatedAt: true },
    }) : [],
  ]);
  const state = !vault ? "setup" : key ? "unlocked" : "locked";
  const lockedFor = vault?.lockedUntil && vault.lockedUntil.getTime() > now ? vault.lockedUntil.getTime() - now : 0;

  return (
    <ConfidentialVault
      state={state}
      entries={state === "unlocked" && key ? openEntries(key.dek, rows) : []}
      remainingMs={key ? key.expiresAt - now : 0}
      lockedMinutes={lockedFor ? Math.ceil(lockedFor / 60_000) : 0}
    />
  );
}
