"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { LOCKOUT_MS, MAX_ATTEMPTS, sealEntry, unlockedKey, VAULT_COOKIE, VAULT_IDLE_MS, VAULT_PATH, type VaultOwner } from "@/lib/vault";
import { deriveKey, open, openForServer, randomKey, randomSalt, seal, sealCookie, sealForServer } from "@/lib/vault-crypto";
import { claimVaultReset, sendVaultReset } from "@/lib/vault-reset";
import { newVaultPasswordSchema, vaultCommandSchema, vaultEntrySchema, vaultPasswordSchema } from "@/lib/vault-validation";

class VaultError extends Error {}
export type VaultActionResult = { ok: true; message?: string } | { ok: false; error: string };

type TransactionClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "strict" as const,
  // Secure cookies are dropped over plain HTTP, which local LAN testing uses.
  secure: process.env.NODE_ENV === "production",
  path: VAULT_PATH,
};

function minutes(ms: number) {
  const count = Math.max(1, Math.ceil(ms / 60_000));
  return `${count} ${count === 1 ? "minute" : "minutes"}`;
}

/** A new password wraps the same data key, so every saved entry stays readable. */
async function wrapForPassword(dek: Uint8Array, password: string) {
  const kdfSalt = randomSalt();
  return { kdfSalt, dekByPassword: seal(await deriveKey(password, kdfSalt), dek) };
}

/**
 * Checks a vault password under a row lock, so parallel guesses cannot slip past
 * the attempt counter. A wrong password is returned, not thrown: the counter
 * update must commit.
 */
async function verifyPassword(tx: TransactionClient, userId: string, password: string, now: number): Promise<{ dek: Buffer } | { error: string }> {
  await tx.$queryRaw`SELECT "userId" FROM "vault" WHERE "userId" = ${userId}::uuid FOR UPDATE`;
  const vault = await tx.vault.findUnique({ where: { userId } });
  if (!vault) throw new VaultError("Set up your vault first.");
  if (vault.lockedUntil && vault.lockedUntil.getTime() > now) {
    return { error: `Too many incorrect attempts. Try again in ${minutes(vault.lockedUntil.getTime() - now)}.` };
  }
  const dek = open(await deriveKey(password, vault.kdfSalt), vault.dekByPassword);
  if (dek) {
    if (vault.failedAttempts || vault.lockedUntil) await tx.vault.update({ where: { userId }, data: { failedAttempts: 0, lockedUntil: null } });
    return { dek };
  }
  const failedAttempts = vault.failedAttempts + 1;
  if (failedAttempts >= MAX_ATTEMPTS) {
    await tx.vault.update({ where: { userId }, data: { failedAttempts: 0, lockedUntil: new Date(now + LOCKOUT_MS) } });
    return { error: `Too many incorrect attempts. The vault is locked for ${minutes(LOCKOUT_MS)}.` };
  }
  await tx.vault.update({ where: { userId }, data: { failedAttempts } });
  const left = MAX_ATTEMPTS - failedAttempts;
  return { error: `Incorrect vault password. ${left} ${left === 1 ? "attempt" : "attempts"} left before a ${minutes(LOCKOUT_MS)} lockout.` };
}

export async function mutateVault(form: FormData): Promise<VaultActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (session.user.role === "admin") return { ok: false, error: "The vault is available to user accounts." };
  const input = Object.fromEntries(form);
  const command = vaultCommandSchema.safeParse(input);
  if (!command.success) return { ok: false, error: "Invalid vault action. Refresh and try again." };
  const { operation, entryId, token } = command.data;
  const userId = session.user.id;
  const owner: VaultOwner = { userId, sessionId: session.session.id };
  const jar = await cookies();
  const now = Date.now();

  // Every successful vault request restarts the idle window.
  function unlock(dek: Uint8Array) {
    jar.set(VAULT_COOKIE, sealCookie({ ...owner, dek: Buffer.from(dek).toString("base64"), expiresAt: now + VAULT_IDLE_MS }), { ...COOKIE_OPTIONS, maxAge: VAULT_IDLE_MS / 1000 });
  }
  function newPassword() {
    const parsed = newVaultPasswordSchema.safeParse(input);
    if (!parsed.success) throw new VaultError(parsed.error.issues[0].message);
    return parsed.data.password;
  }
  function entry() {
    const parsed = vaultEntrySchema.safeParse(input);
    if (!parsed.success) throw new VaultError(parsed.error.issues[0].message);
    return parsed.data;
  }
  function requireUnlocked() {
    const key = unlockedKey(jar.get(VAULT_COOKIE)?.value, owner, now);
    if (!key) throw new VaultError("Your vault locked after 15 minutes of inactivity. Unlock it to continue.");
    return key.dek;
  }

  try {
    let message: string | undefined;
    if (operation === "lock") {
      jar.set(VAULT_COOKIE, "", { ...COOKIE_OPTIONS, maxAge: 0 });
    } else if (operation === "touch") {
      unlock(requireUnlocked());
      // Only the cookie changes; nothing on the page needs re-rendering.
      return { ok: true };
    } else if (operation === "setup") {
      const password = newPassword();
      if (await prisma.vault.findUnique({ where: { userId }, select: { userId: true } })) throw new VaultError("Your vault is already set up. Refresh the page.");
      const dek = randomKey();
      await prisma.vault.create({ data: { userId, ...(await wrapForPassword(dek, password)), dekByServer: sealForServer(dek) } });
      unlock(dek);
      message = "Your vault is ready.";
    } else if (operation === "unlock" || operation === "changePassword") {
      const password = operation === "unlock" ? vaultPasswordSchema.safeParse(input.password) : vaultPasswordSchema.safeParse(input.currentPassword);
      if (!password.success) throw new VaultError("Incorrect vault password.");
      const replacement = operation === "changePassword" ? newPassword() : null;
      const result = await prisma.$transaction(async (tx) => {
        const verified = await verifyPassword(tx, userId, password.data, now);
        if ("dek" in verified && replacement) {
          await tx.vault.update({ where: { userId }, data: await wrapForPassword(verified.dek, replacement) });
        }
        return verified;
      }, { timeout: 15_000 });
      if ("error" in result) return { ok: false, error: result.error };
      unlock(result.dek);
      message = replacement ? "Vault password changed." : undefined;
    } else if (operation === "requestReset") {
      if (!await prisma.vault.findUnique({ where: { userId }, select: { userId: true } })) throw new VaultError("Set up your vault first.");
      const baseURL = auth.options.baseURL;
      if (!baseURL) throw new Error("BETTER_AUTH_URL is not configured.");
      try {
        if (await sendVaultReset({ id: userId, email: session.user.email }, baseURL, new Date(now)) === "throttled") {
          throw new VaultError("A reset link was just sent. Check your email, or try again in a minute.");
        }
      } catch (error) {
        if (error instanceof VaultError) throw error;
        console.error("[vault:reset-email]", error);
        throw new VaultError("Could not send the reset email. Please try again later.");
      }
      return { ok: true, message: `We sent a reset link to ${session.user.email}. It expires in 30 minutes.` };
    } else if (operation === "completeReset") {
      if (!token) throw new VaultError("This reset link is invalid.");
      const password = newPassword();
      const dek = await prisma.$transaction(async (tx) => {
        if (!await claimVaultReset(tx, token, userId, new Date(now))) throw new VaultError("This reset link is invalid, expired, or already used. Request a new one from the vault.");
        const vault = await tx.vault.findUnique({ where: { userId }, select: { dekByServer: true } });
        const key = vault && openForServer(vault.dekByServer);
        if (!key) throw new Error("Vault data key could not be recovered.");
        await tx.vault.update({ where: { userId }, data: { ...(await wrapForPassword(key, password)), failedAttempts: 0, lockedUntil: null } });
        return key;
      }, { timeout: 15_000 });
      unlock(dek);
      message = "Vault password reset. Your entries are unchanged.";
    } else {
      const dek = requireUnlocked();
      if (operation === "create") {
        await prisma.confidentialEntry.create({ data: { userId, payload: sealEntry(dek, entry()) } });
      } else if (!entryId) {
        throw new VaultError("Choose an entry.");
      } else {
        // Scoped by owner: another user's entry id matches nothing.
        const changed = operation === "edit"
          ? await prisma.confidentialEntry.updateMany({ where: { id: entryId, userId }, data: { payload: sealEntry(dek, entry()) } })
          : await prisma.confidentialEntry.deleteMany({ where: { id: entryId, userId } });
        if (!changed.count) throw new VaultError("This entry no longer exists.");
      }
      unlock(dek);
    }
    revalidatePath(VAULT_PATH);
    return { ok: true, message };
  } catch (error) {
    if (error instanceof VaultError) return { ok: false, error: error.message };
    console.error("[vault]", error);
    return { ok: false, error: "Could not save this change. Refresh and try again." };
  }
}
