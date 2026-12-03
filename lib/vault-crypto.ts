import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, scrypt } from "node:crypto";

/**
 * AES-256-GCM primitives for the confidential vault. Every sealed value is
 * iv (12 bytes) | auth tag (16 bytes) | ciphertext, so a wrong key or a changed
 * byte fails authentication instead of returning garbage.
 */
const IV_BYTES = 12;
const TAG_BYTES = 16;
export const KEY_BYTES = 32;
export const SALT_BYTES = 16;

// scrypt N=2^15, r=8 needs 128 * N * r = 32 MiB; Node's default cap is exactly
// that, so the limit is raised explicitly.
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/** A Prisma `Bytes` value (Uint8Array backed by a plain ArrayBuffer). */
export type Sealed = Uint8Array<ArrayBuffer>;

export function seal(key: Uint8Array, plaintext: Uint8Array): Sealed {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return new Uint8Array(Buffer.concat([iv, cipher.getAuthTag(), ciphertext]));
}

/** The plaintext, or null when the key is wrong or the data was altered. */
export function open(key: Uint8Array, sealed: Uint8Array): Buffer | null {
  if (sealed.length < IV_BYTES + TAG_BYTES) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, IV_BYTES));
    decipher.setAuthTag(sealed.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(sealed.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
  } catch {
    return null;
  }
}

/** The key that wraps the data key, derived from the vault password. */
export function deriveKey(password: string, salt: Uint8Array): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, KEY_BYTES, SCRYPT, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export function randomKey(): Buffer {
  return randomBytes(KEY_BYTES);
}

export function randomSalt(): Sealed {
  return new Uint8Array(randomBytes(SALT_BYTES));
}

/**
 * VAULT_MASTER_KEY is 32 random bytes, base64. Two independent keys are derived
 * from it so the reset copy of a data key and the unlock cookie never share one.
 */
function serverKey(purpose: "vault data key" | "vault unlock cookie"): Buffer {
  const master = Buffer.from(process.env.VAULT_MASTER_KEY?.trim() ?? "", "base64");
  if (master.length !== KEY_BYTES) throw new Error("VAULT_MASTER_KEY must be 32 random bytes, base64-encoded.");
  return Buffer.from(hkdfSync("sha256", master, new Uint8Array(0), `humanka ${purpose}`, KEY_BYTES));
}

/** Wraps a data key so an email reset can re-wrap it under a new password. */
export function sealForServer(dek: Uint8Array): Sealed {
  return seal(serverKey("vault data key"), dek);
}

export function openForServer(sealed: Uint8Array): Buffer | null {
  return open(serverKey("vault data key"), sealed);
}

export type UnlockCookie = { userId: string; sessionId: string; dek: string; expiresAt: number };

/** An opaque, authenticated cookie value holding the unlocked data key. */
export function sealCookie(value: UnlockCookie): string {
  return Buffer.from(seal(serverKey("vault unlock cookie"), Buffer.from(JSON.stringify(value)))).toString("base64url");
}

export function openCookie(value: string | undefined): UnlockCookie | null {
  if (!value) return null;
  const plaintext = open(serverKey("vault unlock cookie"), Buffer.from(value, "base64url"));
  if (!plaintext) return null;
  try {
    return JSON.parse(plaintext.toString("utf8")) as UnlockCookie;
  } catch {
    return null;
  }
}
