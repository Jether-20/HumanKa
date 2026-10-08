import assert from "node:assert/strict";
import test from "node:test";
import { APIError } from "better-auth/api";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

// Capture the configured middleware without starting auth or connecting to a DB.
const load = typescriptLoader({
  "better-auth": { betterAuth: (options) => options },
  "better-auth/api": { APIError, createAuthMiddleware: (handler) => handler, getSessionFromCtx: async () => ({ user: { emailVerified: true } }) },
  "better-auth/adapters/prisma": { prismaAdapter: () => ({}) },
  "better-auth/next-js": { nextCookies: () => ({}) },
  "better-auth/plugins/username": { username: () => ({}) },
  "@/db/prisma": { prisma: {} },
  "@/lib/email": { getEmailDeliveryConfig: () => ({}) },
});
const before = load("lib/auth.ts").auth.hooks.before;

test("profile API rejects username and display username updates", async () => {
  for (const body of [{ username: "new_handle" }, { displayUsername: "NewHandle" }, { username: null }]) {
    await assert.rejects(before({ path: "/update-user", body }), /username cannot be changed/);
  }
});

test("username selection remains available during sign-up", async () => {
  await before({ path: "/sign-up/email", body: { username: "new_user" } });
});

test("profile updates accept middle name edits and clearing, and valid birthdates", async () => {
  for (const middleName of ["Marie", ""]) {
    await before({ path: "/update-user", body: { middleName, birthdate: "1995-05-20T00:00:00.000Z" } });
  }
});

test("profile API enforces the sign-up birthdate rules", async () => {
  for (const birthdate of ["", "not-a-date", "2999-01-01", new Date().toISOString()]) {
    await assert.rejects(before({ path: "/update-user", body: { birthdate } }));
  }
});
