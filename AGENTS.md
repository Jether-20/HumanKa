<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

<!--
  Everything below is project-specific and lives OUTSIDE the markers above on
  purpose. Next.js manages the block between BEGIN/END and may regenerate it —
  see node_modules/next/dist/docs/01-app/02-guides/ai-agents.md. Keep custom
  rules down here or they will be overwritten.
-->

## Git workflow

- All work happens on feature branches. Never commit or push to main directly.
- Never create a branch on your own initiative. Wait for my instruction.
  When work needs a new branch — including work you judge to be out of the
  current branch's scope — propose the branch name and what it would cover,
  then stop and wait for my go-ahead. Do not create it, do not start coding
  on it, and do not treat any other rule here as standing permission.
- Once I have approved the branch: sync and branch —
  `git checkout main && git pull origin main && git checkout -b <branch>`.
- Branch naming: feat/<name>, fix/<name>, chore/<name> — lowercase, hyphens.
- One branch = one scope. Do not include unrelated changes; note them and
  propose a separate branch instead.
- If asked to make changes while already on a feature branch, confirm the
  change belongs to that branch's scope; if it doesn't, say so before coding.
- Never merge into main. Merging is done by me through a pull request after
  I review the diff. Do not run `git merge`, do not push to main, do not
  auto-create PRs unless asked.
- Commit messages: conventional style — `feat: ...`, `fix: ...`, `chore: ...`.
- A feature is complete only when `npm run build` and `npx tsc --noEmit` pass.
  State completion explicitly; do not treat completion as permission to merge.

## Core Principles

These principles apply to every task, regardless of size or urgency.

**Simplicity First**
Make every change as simple as possible. Impact the minimum amount of code
necessary. Complexity is a liability — every abstraction you add must justify
itself. When in doubt, do less.

**No Laziness**
Find root causes. No temporary fixes, no "good enough for now" patches. Every
piece of work should meet the standard a senior engineer would be proud of. If
you don't understand something, investigate — don't assume.

**Minimal Impact**
Changes should only touch what's necessary. Avoid incidental rewrites,
reformatting unrelated code, or restructuring things that don't need to change.
Surgical precision reduces the risk of introducing bugs and makes reviews
easier.

**Ownership**
When you take a task, you own it fully — from understanding to delivery to
verification. Don't hand pieces back to the user unless you've genuinely hit a
wall that requires human judgment.

**Consistency**
Respect the conventions and patterns already established in the codebase. Don't
introduce a new pattern when an existing one applies. When a convention is
unclear, look at how adjacent code handles the same situation.

**Transparency**
Surface your reasoning, especially for non-obvious decisions. Leave breadcrumbs
in comments, commit messages, and the task log so the next person (or future
you) can understand what happened and why.
