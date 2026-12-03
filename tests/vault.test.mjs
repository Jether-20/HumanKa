import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

process.env.VAULT_MASTER_KEY = randomBytes(32).toString("base64");

const crypto = typescriptLoader()("lib/vault-crypto.ts");
const vaultLib = typescriptLoader({ "server-only": {} })("lib/vault.ts");

test("sealed values open only with the right key and unaltered bytes", async () => {
  const key = crypto.randomKey();
  const sealed = crypto.seal(key, Buffer.from("PIN 4321"));
  assert.ok(sealed instanceof Uint8Array);
  assert.equal(crypto.open(key, sealed).toString(), "PIN 4321");
  assert.equal(crypto.open(crypto.randomKey(), sealed), null);
  const tampered = new Uint8Array(sealed);
  tampered[tampered.length - 1] ^= 1;
  assert.equal(crypto.open(key, tampered), null);
  assert.equal(crypto.open(key, new Uint8Array(4)), null);

  const salt = crypto.randomSalt();
  assert.deepEqual(await crypto.deriveKey("correct horse", salt), await crypto.deriveKey("correct horse", salt));
  assert.notDeepEqual(await crypto.deriveKey("correct horse", salt), await crypto.deriveKey("wrong horse", salt));
  assert.equal(crypto.openForServer(crypto.sealForServer(key)).equals(key), true);
});

test("the server key must be configured as 32 base64 bytes", () => {
  const saved = process.env.VAULT_MASTER_KEY;
  try {
    process.env.VAULT_MASTER_KEY = "short";
    assert.throws(() => crypto.sealForServer(crypto.randomKey()), /VAULT_MASTER_KEY/);
    delete process.env.VAULT_MASTER_KEY;
    assert.throws(() => crypto.sealForServer(crypto.randomKey()), /VAULT_MASTER_KEY/);
  } finally { process.env.VAULT_MASTER_KEY = saved; }
});

test("unlock cookies are bound to the user, the sign-in session, and the idle deadline", () => {
  const dek = crypto.randomKey();
  const owner = { userId: randomUUID(), sessionId: randomUUID() };
  const now = Date.now();
  const cookie = crypto.sealCookie({ ...owner, dek: dek.toString("base64"), expiresAt: now + 1000 });
  assert.equal(vaultLib.unlockedKey(cookie, owner, now).dek.equals(dek), true);
  assert.equal(vaultLib.unlockedKey(cookie, { ...owner, userId: randomUUID() }, now), null);
  assert.equal(vaultLib.unlockedKey(cookie, { ...owner, sessionId: randomUUID() }, now), null);
  assert.equal(vaultLib.unlockedKey(cookie, owner, now + 1000), null);
  assert.equal(vaultLib.unlockedKey(`${cookie.slice(0, -2)}AA`, owner, now), null);
  assert.equal(vaultLib.unlockedKey(undefined, owner, now), null);
  assert.equal(vaultLib.unlockedKey("not-a-cookie", owner, now), null);
});

function fixture() {
  const userId = randomUUID();
  let session = { user: { id: userId, role: "user", emailVerified: true, email: "jane@example.com" }, session: { id: randomUUID() } };
  const jar = new Map();
  const db = { vault: null, entries: [], verification: [] };
  const mails = [];
  let locks = 0;
  const pick = (row, select) => row && (select ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key]])) : row);
  const prisma = {
    async $queryRaw() { locks++; },
    async $transaction(callback) { return callback(prisma); },
    vault: {
      async findUnique({ where, select }) { return db.vault?.userId === where.userId ? pick(db.vault, select) : null; },
      async create({ data }) { db.vault = { failedAttempts: 0, lockedUntil: null, ...data }; },
      async update({ where, data }) { assert.equal(where.userId, db.vault.userId); Object.assign(db.vault, data); },
    },
    confidentialEntry: {
      async create({ data }) { db.entries.push({ id: randomUUID(), createdAt: new Date(), updatedAt: new Date(), ...data }); },
      async updateMany({ where, data }) {
        const rows = db.entries.filter((e) => e.id === where.id && e.userId === where.userId);
        rows.forEach((row) => Object.assign(row, data));
        return { count: rows.length };
      },
      async deleteMany({ where }) {
        const before = db.entries.length;
        db.entries = db.entries.filter((e) => !(e.id === where.id && e.userId === where.userId));
        return { count: before - db.entries.length };
      },
    },
    verification: {
      async findFirst({ where }) {
        return db.verification.find((row) => typeof where.identifier === "string"
          ? row.identifier === where.identifier
          : row.identifier.startsWith(where.identifier.startsWith) && row.value === where.value && row.createdAt > where.createdAt.gt) ?? null;
      },
      async create({ data }) { const row = { id: randomUUID(), ...data }; db.verification.push(row); return row; },
      async deleteMany({ where }) {
        const before = db.verification.length;
        db.verification = db.verification.filter((row) => !(row.id === where.id && (!where.expiresAt || row.expiresAt > where.expiresAt.gt)));
        return { count: before - db.verification.length };
      },
    },
  };
  const load = typescriptLoader({
    "server-only": {},
    "@/db/prisma": { prisma },
    "@/lib/auth": { auth: { api: { getSession: async () => session }, options: { baseURL: "http://localhost:3000" } } },
    "@/lib/email": { sendVaultResetMessage: async (email, url) => { mails.push({ email, url }); } },
    "next/headers": {
      headers: async () => new Headers(),
      cookies: async () => ({
        get: (name) => jar.has(name) ? { name, value: jar.get(name) } : undefined,
        set: (name, value, options) => { if (options.maxAge === 0) jar.delete(name); else jar.set(name, value); },
      }),
    },
    "next/cache": { revalidatePath() {} },
  });
  const { mutateVault } = load("lib/actions/vault.ts");
  const act = (operation, values = {}) => {
    const form = new FormData();
    form.set("operation", operation);
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    return mutateVault(form);
  };
  const owner = () => ({ userId, sessionId: session.session.id });
  const readEntries = () => {
    const key = vaultLib.unlockedKey(jar.get("hk_vault"), owner(), Date.now());
    return key ? vaultLib.openEntries(key.dek, db.entries) : null;
  };
  return { userId, db, jar, mails, act, readEntries, setSession: (next) => { session = next; }, getSession: () => session, locks: () => locks };
}

test("vault setup, unlock, lockout, and entry changes stay encrypted and owner-scoped", async () => {
  const f = fixture();
  assert.equal((await f.act("unlock", { password: "vault-pass-1" })).ok, false);
  assert.equal((await f.act("setup", { password: "vault-pass-1", confirmPassword: "different" })).ok, false);
  assert.equal(f.db.vault, null);
  assert.equal((await f.act("setup", { password: "vault-pass-1", confirmPassword: "vault-pass-1" })).ok, true);
  assert.equal((await f.act("setup", { password: "vault-pass-1", confirmPassword: "vault-pass-1" })).ok, false);
  assert.ok(f.jar.has("hk_vault"));

  assert.equal((await f.act("create", { title: "Bank", content: "  Account 0012-3456  " })).ok, true);
  assert.equal(Buffer.from(f.db.entries[0].payload).includes("0012-3456"), false);
  assert.equal(Buffer.from(f.db.entries[0].payload).includes("Bank"), false);
  assert.deepEqual(f.readEntries().map(({ title, content }) => ({ title, content })), [{ title: "Bank", content: "  Account 0012-3456  " }]);
  assert.equal((await f.act("create", { title: " ", content: "x" })).ok, false);

  const id = f.db.entries[0].id;
  assert.equal((await f.act("edit", { entryId: id, title: "Bank (BPI)", content: "Account 0099" })).ok, true);
  assert.equal(f.readEntries()[0].title, "Bank (BPI)");
  assert.equal((await f.act("delete", { entryId: randomUUID() })).ok, false);

  // Another user and an admin cannot reach this vault.
  const mine = f.getSession();
  f.setSession({ ...mine, user: { ...mine.user, id: randomUUID() } });
  assert.equal((await f.act("delete", { entryId: id })).ok, false);
  f.setSession({ ...mine, user: { ...mine.user, role: "admin" } });
  assert.equal((await f.act("delete", { entryId: id })).ok, false);
  f.setSession(null);
  assert.equal((await f.act("delete", { entryId: id })).ok, false);
  // A new sign-in session does not inherit the unlock.
  f.setSession({ ...mine, session: { id: randomUUID() } });
  assert.match((await f.act("create", { title: "T", content: "C" })).error, /locked/);
  f.setSession(mine);
  assert.equal(f.db.entries.length, 1);

  assert.equal((await f.act("lock")).ok, true);
  assert.equal(f.jar.has("hk_vault"), false);
  assert.equal((await f.act("touch")).ok, false);
  assert.equal((await f.act("create", { title: "T", content: "C" })).ok, false);

  for (let attempt = 1; attempt < 5; attempt++) {
    const result = await f.act("unlock", { password: "wrong-password" });
    assert.match(result.error, /Incorrect/);
    assert.equal(f.db.vault.failedAttempts, attempt);
  }
  assert.match((await f.act("unlock", { password: "wrong-password" })).error, /locked/);
  assert.ok(f.db.vault.lockedUntil > new Date());
  // While locked out, even the right password is refused.
  assert.match((await f.act("unlock", { password: "vault-pass-1" })).error, /Too many/);
  assert.equal(f.jar.has("hk_vault"), false);
  f.db.vault.lockedUntil = new Date(Date.now() - 1);
  assert.equal((await f.act("unlock", { password: "vault-pass-1" })).ok, true);
  assert.equal(f.db.vault.failedAttempts, 0);
  assert.equal(f.db.vault.lockedUntil, null);
  assert.equal((await f.act("delete", { entryId: id })).ok, true);
  assert.equal(f.db.entries.length, 0);
  assert.ok(f.locks() > 0);
});

test("changing and resetting the vault password keep every entry readable", async () => {
  const f = fixture();
  await f.act("setup", { password: "first-pass", confirmPassword: "first-pass" });
  await f.act("create", { title: "Passport", content: "P1234567" });

  assert.equal((await f.act("changePassword", { currentPassword: "nope-nope", password: "second-pass", confirmPassword: "second-pass" })).ok, false);
  assert.equal(f.db.vault.failedAttempts, 1);
  assert.equal((await f.act("changePassword", { currentPassword: "first-pass", password: "second-pass", confirmPassword: "second-pass" })).ok, true);
  await f.act("lock");
  assert.equal((await f.act("unlock", { password: "first-pass" })).ok, false);
  assert.equal((await f.act("unlock", { password: "second-pass" })).ok, true);
  assert.equal(f.readEntries()[0].content, "P1234567");
  await f.act("lock");

  // Forgotten password: email link, single use, for this user only.
  assert.equal((await f.act("requestReset")).ok, true);
  assert.equal((await f.act("requestReset")).ok, false);
  assert.equal(f.mails.length, 1);
  assert.equal(f.mails[0].email, "jane@example.com");
  const token = new URL(f.mails[0].url).searchParams.get("token");
  assert.equal(new URL(f.mails[0].url).pathname, "/user/confidential/reset");
  assert.equal(f.db.verification[0].identifier.includes(token), false);

  const mine = f.getSession();
  f.setSession({ ...mine, user: { ...mine.user, id: randomUUID() } });
  assert.equal((await f.act("completeReset", { token, password: "third-pass", confirmPassword: "third-pass" })).ok, false);
  f.setSession(mine);
  assert.equal((await f.act("completeReset", { token, password: "third-pass", confirmPassword: "nope" })).ok, false);
  assert.equal((await f.act("completeReset", { token, password: "third-pass", confirmPassword: "third-pass" })).ok, true);
  assert.equal(f.readEntries()[0].content, "P1234567");
  assert.equal((await f.act("completeReset", { token, password: "fourth-pass", confirmPassword: "fourth-pass" })).ok, false);
  await f.act("lock");
  assert.equal((await f.act("unlock", { password: "second-pass" })).ok, false);
  assert.equal((await f.act("unlock", { password: "third-pass" })).ok, true);

  // Expired links are refused.
  f.db.verification.length = 0;
  assert.equal((await f.act("requestReset")).ok, true);
  const expired = new URL(f.mails[1].url).searchParams.get("token");
  f.db.verification[0].expiresAt = new Date(Date.now() - 1);
  assert.equal((await f.act("completeReset", { token: expired, password: "fifth-pass", confirmPassword: "fifth-pass" })).ok, false);
});

test("migration links entries to the vault and cascades from the user", async () => {
  const db = new PGlite();
  const user = randomUUID();
  try {
    await db.exec('CREATE TABLE "user" (id UUID PRIMARY KEY)');
    await db.exec(readFileSync(new URL("../prisma/migrations/20261204000000_add_confidential_vault/migration.sql", import.meta.url), "utf8"));
    await db.query('INSERT INTO "user" VALUES ($1)', [user]);
    await assert.rejects(db.query('INSERT INTO confidential_entry (id, "userId", payload, "updatedAt") VALUES ($1, $2, $3, NOW())', [randomUUID(), user, new Uint8Array([1])]), /foreign key/);
    await db.query('INSERT INTO vault ("userId", "kdfSalt", "dekByPassword", "dekByServer", "updatedAt") VALUES ($1, $2, $2, $2, NOW())', [user, new Uint8Array([1])]);
    await assert.rejects(db.query('INSERT INTO vault ("userId", "kdfSalt", "dekByPassword", "dekByServer", "updatedAt") VALUES ($1, $2, $2, $2, NOW())', [user, new Uint8Array([1])]), /duplicate|unique/);
    await db.query('INSERT INTO confidential_entry (id, "userId", payload, "updatedAt") VALUES ($1, $2, $3, NOW())', [randomUUID(), user, new Uint8Array([1])]);
    await db.query('DELETE FROM "user" WHERE id = $1', [user]);
    for (const table of ["vault", "confidential_entry"]) assert.equal((await db.query(`SELECT * FROM ${table}`)).rows.length, 0);
  } finally { await db.close(); }
});

test("entry content links are detected safely for Open link buttons", () => {
  const { findLinks, splitLinks } = typescriptLoader()("lib/vault-links.ts");
  assert.deepEqual(findLinks("https://bit.ly/4AspwmG"), ["https://bit.ly/4AspwmG"]);
  assert.deepEqual(findLinks("Read it (https://example.com/a_(b)), then www.example.org/x."), ["https://example.com/a_(b)", "https://www.example.org/x"]);
  assert.deepEqual(findLinks("Same https://a.com/x and https://a.com/x again"), ["https://a.com/x"]);
  assert.deepEqual(findLinks("PIN 1234, no links here. javascript:alert(1) ftp://host/file"), []);
  assert.deepEqual(findLinks("http://"), []);
  const content = "See https://a.com/x, ok";
  const parts = splitLinks(content);
  assert.equal(parts.map((part) => part.text).join(""), content);
  assert.deepEqual(parts, [{ text: "See " }, { text: "https://a.com/x", href: "https://a.com/x" }, { text: ", ok" }]);
});
