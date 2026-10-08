"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";

/** Longest real IANA identifier is well under this; the cap is a sanity bound. */
const MAX_ZONE_LENGTH = 64;

/**
 * Records the browser's IANA zone against the account. Every day and hour
 * boundary in the analytics depends on it, and a UTC fallback is eight hours
 * wrong in Manila — late evening work would land on the wrong day entirely.
 *
 * Called once, from the client, only when the column is still empty.
 */
export async function setTimeZone(timeZone: string): Promise<void> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return;

  if (typeof timeZone !== "string" || timeZone.length > MAX_ZONE_LENGTH) return;

  // The runtime is the authority on what zones exist, so ask it rather than
  // matching a pattern that would wave through a plausible-looking fake.
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
  } catch {
    return;
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { timeZone },
  });

  revalidatePath("/insights");
}
