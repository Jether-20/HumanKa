<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.




## Git workflow

- All work happens on feature branches. Never commit or push to main directly.
- Before starting any feature, fix, or chore: sync and branch first —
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


  
<!-- END:nextjs-agent-rules -->
