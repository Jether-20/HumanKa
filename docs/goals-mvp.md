# Goals MVP

Goals own milestones, tasks, and work sessions independently of board tasks.
All milestones are required for this MVP. Progress is the completed task count
divided by the total task count, rounded down for display; empty goals show 0%.
A milestone needs at least one task, all completed, before it can be marked
complete. Every milestone must be marked complete before completing the goal.
Completed goals are read-only to preserve their achievement history.

The first checked task or timer start records `startedAt` and changes the status
from Not Started to In Progress. The user-selected start date determines calendar
duration. Dates use Asia/Manila, consistent with the board; same-day completion
is zero elapsed days. Oct 8 to Dec 20 is 73 days. Completion records its timestamp
and freezes the duration by calculating against that date rather than today.

Timers use server timestamps and accumulated milliseconds. Pause stores the
elapsed interval; resume starts a new interval in the same session. Stop ends
the session. Running timers continue across navigation and refresh. Closing the
last HumanKa tab of the browser that started the timer pauses it
(`components/timer-auto-pause.tsx`). A paused session still occupies the user's
one open session slot. Archiving or completing a goal stops and saves its session.
The page refreshes on focus and every 30 seconds to reconcile other tabs.

Idle guard: while a timer runs, the owning browser reports activity in HumanKa
(at most every 5 minutes) to `lastActivityAt`. One hour after the last activity
the run stops counting and the rest is reserved; at three hours the timer pauses,
so at most two hours are reserved. The tab asks "Still focusing?" at one hour
(also as a browser notification when allowed) and reminds at 2h30m. Reserved
time is moved into `pendingMs` (`settleIdleSession` in `lib/goal-progress.ts`)
when the user returns or the Goals page loads past three hours, and counts only
after the user verifies the session total: all, none, or a custom total capped
at what was recorded.

All mutations authenticate and scope resource lookup to the owner. A per-user
PostgreSQL row lock serializes writes, so task edits cannot race completion and
timer transitions cannot overlap. A partial unique database index additionally
enforces one open work session per user. Archived goals can be restored; explicit
permanent deletion cascades to their milestones, tasks, and sessions.

Database setup: `npx prisma migrate deploy`, then `npx prisma generate`.
The new migration adds four tables without modifying existing board data.
Regression tests cover task-based progress, date validation, completion guards,
ownership, timer accounting, immutable completion history, and database constraints.

## Verification — October 8, 2026

- Applied the pending additive timezone migration and the Goals migration to the
  configured database; generated the Prisma client.
- `npm run build` and `npx tsc --noEmit` passed. The build required network access
  to fetch the project's existing Google Fonts.
- The full test suite passed (28 tests); the Goals suite then passed again with
  an additional lifecycle regression (6 Goals tests total).
- ESLint passed for the changed TypeScript files.
- Browser interaction and visual checks have not been performed in this session.

## Timer response

Start, pause, resume, and stop render immediately through React `useOptimistic`
(`applyGoalTimer` in `lib/goal-progress.ts`), using the server-aligned page clock.
The Server Action still authenticates, locks, and records server timestamps; its
revalidated page replaces the projection, and a rejected or failed save rolls it
back with an error. The optimistic start time can differ from the saved one by
the request latency, so the timer may correct itself by about a second.

The action loads milestones and tasks only for operations that read them
(completion and milestone/task edits), so timer, edit, and archive actions skip
two sequential database round trips. Production functions run in `sin1`
(`vercel.json`), next to the Neon database in `ap-southeast-1`, so sequential
queries no longer depend on a distant default function region.
