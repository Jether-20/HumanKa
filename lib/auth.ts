import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";

import { prisma } from "@/db/prisma";

export const auth = betterAuth({
  appName: "HumanKa",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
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
