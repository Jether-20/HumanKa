# Confidential vault

The **Confidential** item in the main navigation (`/user/confidential`) opens a
private vault. Each entry has a title and free-text content. The page stays
locked until the user enters a **vault password**, which is separate from the
sign-in password.

## Using it

- First visit: choose a vault password (8–128 characters) and confirm it.
- Locked: enter the vault password. Five wrong passwords in a row lock unlocking
  for 15 minutes; the counter resets after a correct password.
- Unlocked: add, edit, search (titles, ignoring case) and delete entries.
  Content is hidden until "Show" is pressed. Links in the content
  (`http://`, `https://` or `www.` addresses) get an "Open link" button,
  up to five per entry, that opens a new tab without revealing the content;
  shown content makes every link clickable. Other schemes such as
  `javascript:` are never linked (`lib/vault-links.ts`). The selection is stored as
  `?entry=<id>`, like Goals.
- The vault locks after 15 minutes without a vault request, when "Lock" is
  pressed, or when the user signs out (the unlock is bound to the sign-in
  session). Activity on the page (click or key press) extends the window, at
  most once a minute.
- Change password needs the current vault password.
- Forgot password: "Forgot vault password?" emails a link to the account
  address. The link opens `/user/confidential/reset` (the user must be signed
  in as the same account), expires in 30 minutes, works once, and can be
  requested once a minute. **Entries are kept** after a reset.

## How it is protected

- Entries (title and content together) are encrypted with AES-256-GCM using a
  random 32-byte data key per vault. The database stores only ciphertext.
- The data key is stored twice: wrapped by a key derived from the vault password
  (scrypt, N=2^15, r=8, p=1, random salt), and wrapped by a key derived from the
  server secret `VAULT_MASTER_KEY`. A wrong password fails GCM authentication;
  no password hash is stored.
- The server-wrapped copy exists only so an email reset can keep the entries.
  **Trade-off:** someone holding both the database and `VAULT_MASTER_KEY` could
  decrypt vaults. A database leak alone cannot. Keep the key out of source
  control and rotate access to it like any production secret.
- Unlocking sets an httpOnly, `SameSite=Strict` cookie `hk_vault` scoped to
  `/user/confidential` (Secure in production). It holds the data key encrypted
  under a separate key derived from `VAULT_MASTER_KEY`, plus the user id, the
  sign-in session id and an expiry. The cookie's max age matches the expiry.
- Every Server Action re-checks the session, refuses admins, validates input
  with Zod, and scopes entry writes by owner. Password checks run under a row
  lock (`SELECT … FOR UPDATE`) so parallel guesses cannot bypass the counter.
- Reset tokens reuse the `verification` table and the email-verification
  scheme: only a SHA-256 digest is stored, and a conditional delete claims it.

Code: `lib/vault-crypto.ts`, `lib/vault.ts`, `lib/vault-reset.ts`,
`lib/vault-validation.ts`, `lib/actions/vault.ts`, `app/user/confidential/`.

## Setup

1. Generate a server key and add it to `.env` locally and to the Vercel project
   (Production and Preview):

   ```sh
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

   ```dotenv
   VAULT_MASTER_KEY=<the generated value>
   ```

   Changing or losing this key makes existing vaults unreadable (including
   unlock cookies and resets). Set it once per environment and keep it.
2. Email reset uses the existing Resend settings (`RESEND_API_KEY`,
   `EMAIL_FROM`) and `BETTER_AUTH_URL` for the link.
3. Apply the additive migration (two new tables, no existing data changes):

   ```sh
   npx prisma migrate deploy
   npx prisma generate
   ```

## Verification

`tests/vault.test.mjs` covers encryption round trips and tampering, the server
key requirement, cookie binding (user, session, expiry, tampering), setup,
lockout after five failures, owner scoping, admin refusal, password change,
email reset (single use, wrong user, expiry, entries kept), and the migration's
foreign keys and cascades in PGlite.
