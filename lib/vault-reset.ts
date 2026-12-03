import { createHash, randomBytes } from "node:crypto";

import { prisma } from "@/db/prisma";
import { sendVaultResetMessage } from "@/lib/email";

export const VAULT_RESET_MS = 30 * 60_000;
/** One reset email per user per minute. */
export const VAULT_RESET_RESEND_MS = 60_000;
const PREFIX = "vault-reset:";

type TransactionClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

// Same scheme as email verification: the email carries an opaque token and the
// table stores only its digest, so a database reader cannot use a pending link.
function identifier(token: string) {
  return `${PREFIX}${createHash("sha256").update(token).digest("hex")}`;
}

export async function sendVaultReset(user: { id: string; email: string }, baseURL: string, now = new Date()): Promise<"sent" | "throttled"> {
  const recent = await prisma.verification.findFirst({
    where: { identifier: { startsWith: PREFIX }, value: JSON.stringify({ userId: user.id }), createdAt: { gt: new Date(now.getTime() - VAULT_RESET_RESEND_MS) } },
    select: { id: true },
  });
  if (recent) return "throttled";

  const token = randomBytes(32).toString("hex");
  const record = await prisma.verification.create({
    data: { identifier: identifier(token), value: JSON.stringify({ userId: user.id }), expiresAt: new Date(now.getTime() + VAULT_RESET_MS), createdAt: now },
  });
  const link = new URL("/user/confidential/reset", baseURL);
  link.searchParams.set("token", token);
  try {
    await sendVaultResetMessage(user.email, link.toString());
  } catch (error) {
    await prisma.verification.deleteMany({ where: { id: record.id } });
    throw error;
  }
  return "sent";
}

/**
 * Claims a reset token for this user inside the caller's transaction. The
 * conditional DELETE is the claim, so concurrent requests have one winner; if
 * the caller's transaction rolls back, the token is restored with it.
 */
export async function claimVaultReset(tx: TransactionClient, token: string, userId: string, now = new Date()): Promise<boolean> {
  const record = await tx.verification.findFirst({ where: { identifier: identifier(token) } });
  if (!record || (JSON.parse(record.value) as { userId?: string }).userId !== userId) return false;
  const claimed = await tx.verification.deleteMany({ where: { id: record.id, expiresAt: { gt: now } } });
  return claimed.count === 1;
}
