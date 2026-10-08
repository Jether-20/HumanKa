import { createHash, randomBytes } from "node:crypto";

import { prisma } from "@/db/prisma";
import { sendVerificationMessage } from "@/lib/email";

export const EMAIL_VERIFICATION_SECONDS = 180;

function identifier(token: string) {
  return `email-verification:${createHash("sha256").update(token).digest("hex")}`;
}

export async function sendEmailVerification({ user, url }: {
  user: { id: string; email: string };
  url: string;
}) {
  // Better Auth's default JWT is stateless. Store only a digest of an opaque
  // replacement token so consumption can be enforced atomically in PostgreSQL.
  const token = randomBytes(32).toString("hex");
  const record = await prisma.verification.create({
    data: {
      identifier: identifier(token),
      value: JSON.stringify({ userId: user.id, email: user.email }),
      expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_SECONDS * 1000),
    },
  });
  const link = new URL(url);
  link.search = new URLSearchParams({ token, callbackURL: "/verify-email" }).toString();
  try {
    await sendVerificationMessage(user.email, link.toString());
  } catch (error) {
    await prisma.verification.deleteMany({ where: { id: record.id } });
    throw error;
  }
}

export async function consumeEmailVerification(token: unknown): Promise<boolean> {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return false;

  return prisma.$transaction(async (tx) => {
    const record = await tx.verification.findFirst({ where: { identifier: identifier(token) } });
    if (!record) return false;
    // The conditional DELETE is the claim: simultaneous requests cannot both
    // consume the same row. Updating the user is part of the same transaction.
    const claimed = await tx.verification.deleteMany({
      where: { id: record.id, expiresAt: { gt: new Date() } },
    });
    if (claimed.count !== 1) return false;
    const { userId, email } = JSON.parse(record.value) as { userId: string; email: string };
    const updated = await tx.user.updateMany({
      where: { id: userId, email, emailVerified: false },
      data: { emailVerified: true },
    });
    return updated.count === 1;
  });
}
