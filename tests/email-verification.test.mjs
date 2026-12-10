import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

function fixture({ configured = true, failRequestClone = false, requireVerification = true } = {}) {
  const db = { user: [], session: [], account: [], verification: [] };
  const records = new Map();
  const messages = [];
  let failDelivery = false;
  const prisma = {
    verification: {
      async create({ data }) {
        const record = { id: randomUUID(), ...data };
        records.set(record.id, record);
        return record;
      },
      async findFirst({ where }) { return [...records.values()].find((row) => row.identifier === where.identifier); },
      async deleteMany({ where }) {
        const record = records.get(where.id);
        if (!record || (where.expiresAt && record.expiresAt <= where.expiresAt.gt)) return { count: 0 };
        records.delete(where.id);
        return { count: 1 };
      },
    },
    user: {
      async findUnique({ where }) { return db.user.find((user) => user.id === where.id); },
      async updateMany({ where, data }) {
        const user = db.user.find((user) => user.id === where.id && user.email === where.email && user.emailVerified === where.emailVerified);
        if (!user) return { count: 0 };
        Object.assign(user, data);
        return { count: 1 };
      },
      async update({ where, data }) { return Object.assign(db.user.find((user) => user.id === where.id), data); },
    },
    async $transaction(callback) { return callback(prisma); },
  };
  const load = typescriptLoader({
    "@/db/prisma": { prisma },
    "@/lib/email": { getEmailDeliveryConfig: () => {
      if (!configured) throw new Error("Email delivery is not configured.");
      return {};
    }, sendVerificationMessage: async (email, url) => {
      if (failDelivery) throw new Error("Delivery failed");
      messages.push({ email, url });
    } },
    "better-auth": { betterAuth: (options) => betterAuth({
      ...options, baseURL: "http://localhost:3000", trustedOrigins: ["http://localhost:3000"],
      secret: "test-only-secret-for-email-verification-123456789", rateLimit: { enabled: false }, logger: { disabled: true },
    }) },
    "better-auth/adapters/prisma": { prismaAdapter: () => memoryAdapter(db) },
    "better-auth/next-js": { nextCookies: () => ({ id: "test-cookies" }) },
  });
  // lib/auth.ts reads the switch once, at load. Most tests pin the verify-first flow.
  const previousFlag = process.env.REQUIRE_EMAIL_VERIFICATION;
  process.env.REQUIRE_EMAIL_VERIFICATION = requireVerification ? "true" : "false";
  const { auth } = load("lib/auth.ts");
  if (previousFlag === undefined) delete process.env.REQUIRE_EMAIL_VERIFICATION;
  else process.env.REQUIRE_EMAIL_VERIFICATION = previousFlag;
  async function request(path, body, headers = {}) {
    const incoming = new Request(`http://localhost:3000/api/auth${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (failRequestClone) {
      let clones = 0;
      incoming.clone = () => {
        // Parsing gets the first clone; emulate Node 22's intermittent failure
        // when Better Auth clones the request again for its delivery callback.
        if (++clones > 1) throw new TypeError("unusable");
        return Request.prototype.clone.call(incoming);
      };
    }
    return auth.handler(incoming);
  }
  async function register() {
    return request("/sign-up/email", {
      name: "Jane Doe", firstName: "Jane", lastName: "Doe", birthdate: "1995-05-20",
      username: "jane_doe", email: "jane@example.com", password: "StrongPassword123!",
    });
  }
  return { auth, db, records, messages, request, register, load, failDelivery: () => { failDelivery = true; } };
}

test("real Better Auth registration sends a link and blocks both login methods until single-use verification", async () => {
  const f = fixture();
  const response = await f.register();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).token, null);
  assert.equal(f.db.session.length, 0);
  assert.equal(f.messages.length, 1);
  assert.equal(f.messages[0].email, "jane@example.com");
  const link = new URL(f.messages[0].url);
  const token = link.searchParams.get("token");
  assert.match(token, /^[a-f0-9]{64}$/);
  const record = [...f.records.values()][0];
  assert.ok(!record.identifier.includes(token));
  assert.ok(record.expiresAt.getTime() <= Date.now() + 180_000);
  assert.ok(record.expiresAt.getTime() > Date.now() + 175_000);
  for (const [path, credentials] of [
    ["/sign-in/email", { email: "jane@example.com" }],
    ["/sign-in/username", { username: "jane_doe" }],
  ]) {
    const blocked = await f.request(path, { ...credentials, password: "StrongPassword123!" });
    assert.equal(blocked.status, 403);
    assert.equal((await blocked.json()).code, "EMAIL_NOT_VERIFIED");
  }
  const results = await Promise.all([f.request(`/verify-email?token=${token}`), f.request(`/verify-email?token=${token}`)]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 400]);
  assert.equal(f.db.user[0].emailVerified, true);
  assert.equal(f.db.session.length, 0, "verification does not automatically sign in");
  assert.equal((await f.request(`/verify-email?token=${token}`)).status, 400);
  const signedIn = await f.request("/sign-in/email", { email: "jane@example.com", password: "StrongPassword123!" });
  assert.equal(signedIn.status, 200);
  assert.ok((await signedIn.json()).token);
  assert.equal((await f.request("/sign-in/username", { username: "jane_doe", password: "StrongPassword123!" })).status, 200);
  const cookie = signedIn.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  f.db.user[0].emailVerified = false;
  assert.equal((await f.request("/update-user", { name: "Changed" }, { cookie })).status, 403);
  assert.equal((await f.request("/change-password", { currentPassword: "StrongPassword123!", newPassword: "AnotherPassword123!" }, { cookie })).status, 403);
});

test("signup still sends verification when the callback request cannot be cloned", async () => {
  const f = fixture({ failRequestClone: true });
  const response = await f.register();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).token, null);
  assert.equal(f.messages.length, 1);
  assert.equal(f.db.user[0].emailVerified, false);
  assert.equal(f.db.session.length, 0);
});

test("missing email configuration blocks signup before creating an account", async () => {
  const f = fixture({ configured: false });
  const response = await f.register();
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "EMAIL_DELIVERY_UNAVAILABLE");
  assert.equal(f.db.user.length, 0);
  assert.equal(f.messages.length, 0);
  assert.equal((await f.request("/send-verification-email", { email: "jane@example.com" })).status, 503);
});

test("expired links fail; resend issues a distinct link; browser results use a fixed local redirect", async () => {
  const f = fixture();
  await f.register();
  const oldToken = new URL(f.messages[0].url).searchParams.get("token");
  [...f.records.values()][0].expiresAt = new Date(Date.now() - 1);
  assert.equal((await f.request(`/verify-email?token=${oldToken}`)).status, 400);
  assert.equal(f.db.user[0].emailVerified, false);
  const sent = await f.request("/send-verification-email", { email: "jane@example.com" });
  assert.equal(sent.status, 200);
  const newToken = new URL(f.messages[1].url).searchParams.get("token");
  assert.notEqual(newToken, oldToken);
  const verified = await f.request(`/verify-email?token=${newToken}&callbackURL=https://example.org`);
  assert.equal(verified.status, 302);
  assert.equal(verified.headers.get("location"), "/verify-email?verified=1");
  const used = await f.request(`/verify-email?token=${newToken}&callbackURL=/verify-email`);
  assert.equal(used.headers.get("location"), "/verify-email?error=INVALID_TOKEN");
  assert.equal((await f.request("/verify-email?token=bad-token")).status, 400);
});

test("delivery failures remove unusable tokens and never create a session", async () => {
  const f = fixture();
  f.failDelivery();
  const response = await f.register();
  // Better Auth preserves registration when initial delivery fails. Resend is
  // awaited directly and surfaces delivery failures, so the account can recover.
  assert.equal(response.status, 200);
  assert.equal(f.records.size, 0);
  assert.equal(f.db.session.length, 0);
  assert.equal((await f.request("/send-verification-email", { email: "jane@example.com" })).status, 500);
});

test("resend does not reveal missing accounts or send mail for already verified accounts", async () => {
  const f = fixture();
  const missing = await f.request("/send-verification-email", { email: "missing@example.com" });
  assert.equal(missing.status, 200);
  assert.equal(f.messages.length, 0);
  await f.register();
  f.db.user[0].emailVerified = true;
  const verified = await f.request("/send-verification-email", { email: "jane@example.com" });
  assert.deepEqual(await missing.json(), await verified.json());
  assert.equal(f.messages.length, 1);
});

test("server session helper rejects unverified existing sessions", async () => {
  let session = { user: { id: randomUUID(), emailVerified: false } };
  const { getSession } = typescriptLoader({
    "server-only": {}, react: { cache: (fn) => fn },
    "next/headers": { headers: async () => new Headers() },
    "@/lib/auth": { auth: { api: { getSession: async () => session } } },
  })("lib/session.ts");
  assert.equal(await getSession(), null);
  session.user.emailVerified = true;
  assert.equal(await getSession(), session);
  session = null;
  assert.equal(await getSession(), null);
});

test("direct server actions reject unverified sessions before database writes", async () => {
  const load = typescriptLoader({
    "@/db/prisma": { prisma: new Proxy({}, { get() { throw new Error("Unexpected database access"); } }) },
    "@/lib/auth": { auth: { api: { getSession: async () => ({ user: { id: randomUUID(), role: "user", emailVerified: false } }) } } },
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath() { throw new Error("Unexpected write"); } },
    "@/lib/task-expiry": { expireTasks() { throw new Error("Unexpected database access"); } },
  });
  assert.equal((await load("lib/actions/tasks.ts").moveTask(new FormData())).ok, false);
  assert.equal((await load("lib/actions/schedules.ts").createSchedule(new FormData())).ok, false);
  assert.equal((await load("lib/actions/goals.ts").mutateGoal(new FormData())).ok, false);
  await load("lib/actions/user.ts").setTimeZone("Asia/Manila");
});

test("token is rejected at exactly its three-minute expiry boundary", async (t) => {
  const f = fixture();
  await f.register();
  const record = [...f.records.values()][0];
  t.mock.timers.enable({ apis: ["Date"], now: record.expiresAt.getTime() });
  const token = new URL(f.messages[0].url).searchParams.get("token");
  assert.equal(await f.load("lib/email-verification.ts").consumeEmailVerification(token), false);
  assert.equal(f.db.user[0].emailVerified, false);
});

test("email transport sends the verification link and surfaces provider failures", async (t) => {
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.EMAIL_FROM;
  const previousSender = process.env.SENDER_EMAIL;
  t.after(() => {
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = previousFrom;
    if (previousSender === undefined) delete process.env.SENDER_EMAIL;
    else process.env.SENDER_EMAIL = previousSender;
  });
  process.env.RESEND_API_KEY = "test-key";
  process.env.EMAIL_FROM = "HumanKa <verify@example.com>";
  let providerOk = true;
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: providerOk ? 200 : 503 }));
  const { sendVerificationMessage } = typescriptLoader()("lib/email.ts");
  const url = "https://example.com/api/auth/verify-email?token=test";
  await sendVerificationMessage("jane@example.com", url);
  const [endpoint, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(endpoint, "https://api.resend.com/emails");
  const body = JSON.parse(options.body);
  assert.deepEqual(body.to, ["jane@example.com"]);
  assert.ok(body.text.includes(url));
  assert.ok(body.text.includes("3 minutes"));
  delete process.env.EMAIL_FROM;
  process.env.SENDER_EMAIL = "HumanKa <sender@example.com>";
  await sendVerificationMessage("jane@example.com", url);
  assert.equal(JSON.parse(fetchMock.mock.calls[1].arguments[1].body).from, process.env.SENDER_EMAIL);
  providerOk = false;
  await assert.rejects(sendVerificationMessage("jane@example.com", url), /Could not send/);
  delete process.env.RESEND_API_KEY;
  await assert.rejects(sendVerificationMessage("jane@example.com", url), /not configured/);
});

test("with verification paused, signup creates a ready account without mail or a session, and older unverified accounts get in", async () => {
  const f = fixture({ configured: false, requireVerification: false });
  const response = await f.register();
  assert.equal(response.status, 200);
  const created = await response.json();
  // No session: the form sends the verified account on to the sign-in page.
  assert.equal(created.token, null);
  assert.equal(created.user.emailVerified, true);
  assert.equal(f.messages.length, 0);
  assert.equal(f.db.user[0].emailVerified, true);
  assert.equal(f.db.session.length, 0);

  // A repeat sign-up with a registered email looks the same as a new one and creates nothing.
  const repeat = await (await f.request("/sign-up/email", {
    name: "Jane Doe", firstName: "Jane", lastName: "Doe", birthdate: "1995-05-20",
    username: "another_jane", email: "jane@example.com", password: "StrongPassword123!",
  })).json();
  assert.equal(repeat.token, null);
  assert.equal(repeat.user.emailVerified, true);
  assert.equal(repeat.user.role, "user");
  assert.equal(f.db.user.length, 1);

  // An account created while verification was required, never verified.
  f.db.user[0].emailVerified = false;
  for (const [path, credentials] of [
    ["/sign-in/email", { email: "jane@example.com" }],
    ["/sign-in/username", { username: "jane_doe" }],
  ]) {
    const signIn = await f.request(path, { ...credentials, password: "StrongPassword123!" });
    assert.equal(signIn.status, 200, path);
    assert.equal(f.db.user[0].emailVerified, true);
  }

  // The resend endpoint is closed, so nothing can spend mail sends.
  const resend = await f.request("/send-verification-email", { email: "jane@example.com" });
  assert.equal(resend.status, 503);
  assert.equal(f.messages.length, 0);
});
