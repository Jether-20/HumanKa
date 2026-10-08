# Email verification

HumanKa requires verified email addresses before email/password or username/password sign-in. Registration creates an unverified account, sends a verification link, and opens `/verify-email` without creating a session. Users sign in after verification. This also applies to existing accounts with `emailVerified = false`; they can request a link at `/verify-email`.

## Delivery configuration

Set these server environment variables locally and in the deployment environment:

```dotenv
BETTER_AUTH_URL=https://your-humanka-domain.example
BETTER_AUTH_SECRET=your-existing-auth-secret
RESEND_API_KEY=your-resend-api-key
EMAIL_FROM=HumanKa <verify@your-verified-domain.example>
```

`SENDER_EMAIL` is also supported when `EMAIL_FROM` is absent or empty. `RESEND_API_KEY` must contain a real API key; an empty value cannot send mail. Restart the development server after changing environment variables. Signup and resend return a service-unavailable error if the key or sender is missing; signup does not create an account in that case. With valid configuration, the server sends the initial email automatically during signup; the resend button is only for requesting another link.

Keep secrets out of source control. Configure a verified sending domain in Resend and use its address for `EMAIL_FROM`. Delivery uses the [Resend HTTP API](https://resend.com/docs/api-reference/emails/send-email), with a ten-second timeout. No new dependency or database migration is needed.

Better Auth preserves the registered account if initial email delivery fails and logs the delivery error. The account stays unverified and cannot sign in; the user can retry delivery from `/verify-email`. Resend failures are shown in the form. Missing and already verified accounts receive the same generic resend response. Resends are limited to three requests per minute per IP by Better Auth's server rate limiter (in-memory, per application instance).

## Server enforcement

- [Better Auth's email verification settings](https://better-auth.com/docs/reference/options) require verification for both login methods. A session creation hook additionally refuses unverified users.
- Session cookie caching is disabled so authorization reads database-backed user state. Protected pages, layouts, server actions, and profile mutation endpoints reject existing unverified sessions.
- Better Auth's default stateless verification JWT does not satisfy single-use rejection. HumanKa replaces the emailed token with 32 random bytes, stores only its SHA-256 digest in the existing `verification` table, and handles `/api/auth/verify-email` in the auth before hook.
- Tokens expire 180 seconds after creation. A conditional delete claims the token and the user update happens in the same database transaction. Concurrent uses of a token have at most one winner. A token cannot verify a different email or an already verified account. Legacy/default JWT tokens are not accepted.
- Each resend creates a fresh token. Earlier unused links retain their original expiry, but once the email is verified no outstanding link can succeed. Failed deliveries remove their token record.
- Browser verification redirects only to the local result page. The page's success message is informational; only the database flag grants access.

## Validation

Better Auth must be at least 1.6.24: its [request-cloning fix](https://github.com/better-auth/better-auth/pull/10336) prevents intermittent signup failures before verification delivery on Node 22. A regression test forces that clone failure and checks that registration still sends the email without creating a session. Unverified sign-in errors include a resend link, prefilled when the user signs in with an email address.

`tests/email-verification.test.mjs` exercises real Better Auth handlers with isolated database and delivery boundaries: registration, both login methods, expiry at the exact boundary, concurrent/repeated use, resend, failure recovery, existing sessions, and direct action rejection. It also checks the outgoing email transport without sending real mail.

After configuring delivery, smoke-test registration with a mailbox you control, click the link, sign in, replay the link, and request a second link that you leave unopened for three minutes. Live delivery requires valid Resend credentials and a sender domain.
