import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";

import { prisma } from "@/db/prisma";
import { signUpSchema } from "@/lib/validators";

// Better Auth validates each sign-in/up request's Origin header against these
// (CSRF protection). Locally that's BETTER_AUTH_URL (http://localhost:3000). On
// Vercel the browser origin is the deployment/preview/production URL, which
// Vercel exposes via these system env vars — without them requests are rejected
// with "Invalid origin".
const vercelUrls = [
  process.env.VERCEL_PROJECT_PRODUCTION_URL, // stable production domain
  process.env.VERCEL_URL, // this deployment's unique URL
  process.env.VERCEL_BRANCH_URL, // branch/preview alias
]
  .filter((host): host is string => Boolean(host))
  .map((host) => `https://${host}`);

const baseURL = process.env.BETTER_AUTH_URL ?? vercelUrls[0];

const trustedOrigins = [
  ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
  ...vercelUrls,
];

export const auth = betterAuth({
  appName: "HumanKa",
  baseURL,
  trustedOrigins,
  secret: process.env.BETTER_AUTH_SECRET,
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/update-user") return;
      // Handles are chosen at sign-up and cannot be changed through the API.
      if (ctx.body && ("username" in ctx.body || "displayUsername" in ctx.body)) {
        throw new APIError("BAD_REQUEST", { message: "Your username cannot be changed." });
      }
      if (ctx.body && "birthdate" in ctx.body) {
        const result = signUpSchema.shape.birthdate.safeParse(ctx.body.birthdate);
        if (!result.success) {
          throw new APIError("BAD_REQUEST", { message: result.error.issues[0].message });
        }
      }
    }),
  },
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  advanced: {
    database: {
      // Generate a UUID (crypto.randomUUID, server-side) for every model's id
      // instead of Better Auth's default random string. Required because the
      // Prisma id columns are native `@db.Uuid` — a non-UUID id would be
      // rejected by Postgres.
      generateId: "uuid",
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
  },
  user: {
    additionalFields: {
      firstName: { type: "string", required: true, input: true },
      middleName: { type: "string", required: false, input: true },
      lastName: { type: "string", required: true, input: true },
      birthdate: { type: "date", required: true, input: true },
      // role is server-controlled: never accepted from client sign-up input.
      role: {
        type: "string",
        required: false,
        input: false,
        defaultValue: "user",
      },
      // Written by setTimeZone (lib/actions/user.ts) from the browser, never
      // taken from sign-up input. Exposed on the session so the app shell can
      // tell whether it still needs asking for.
      timeZone: { type: "string", required: false, input: false },
    },
  },
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 30,
      // Lowercase letters, digits and underscores only — mirrors the Zod rule.
      usernameValidator: (value) => /^[a-z0-9_]+$/.test(value),
    }),
    // nextCookies() must stay last so Set-Cookie is forwarded from any
    // server-action based auth calls. Harmless for the client-SDK flow.
    nextCookies(),
  ],
});
