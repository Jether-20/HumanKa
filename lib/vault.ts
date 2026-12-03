import "server-only";

import { open, openCookie, seal, type Sealed } from "@/lib/vault-crypto";

export const VAULT_PATH = "/user/confidential";
export const VAULT_COOKIE = "hk_vault";
/** The vault locks after this long without a vault request. */
export const VAULT_IDLE_MS = 15 * 60_000;
export const MAX_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60_000;

export type VaultOwner = { userId: string; sessionId: string };
export type VaultEntry = { id: string; title: string; content: string; createdAt: Date; updatedAt: Date };

/**
 * The unlocked data key, if the cookie is authentic, unexpired, and belongs to
 * this user's current sign-in session. Signing out ends the session, so an
 * unlock never carries over to a later sign-in.
 */
export function unlockedKey(cookie: string | undefined, owner: VaultOwner, now: number): { dek: Buffer; expiresAt: number } | null {
  const value = openCookie(cookie);
  if (!value || value.userId !== owner.userId || value.sessionId !== owner.sessionId || value.expiresAt <= now) return null;
  const dek = Buffer.from(value.dek, "base64");
  return dek.length === 32 ? { dek, expiresAt: value.expiresAt } : null;
}

export function sealEntry(dek: Uint8Array, entry: { title: string; content: string }): Sealed {
  return seal(dek, Buffer.from(JSON.stringify({ title: entry.title, content: entry.content })));
}

/** Decrypted entries; a row that fails authentication is left out rather than shown corrupted. */
export function openEntries(dek: Uint8Array, rows: { id: string; payload: Uint8Array; createdAt: Date; updatedAt: Date }[]): VaultEntry[] {
  return rows.flatMap(({ payload, ...row }) => {
    const plaintext = open(dek, payload);
    if (!plaintext) return [];
    const { title, content } = JSON.parse(plaintext.toString("utf8")) as { title: string; content: string };
    return [{ ...row, title, content }];
  });
}
