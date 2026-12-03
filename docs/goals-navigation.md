# Goals navigation

Main navigation reads Board, Schedule, Goals, Analytics, Notifications on desktop
and mobile. Goals lives at `app/user/goals` (`/user/goals`) inside the
authenticated app shell. The former `/user/calendar` route has no redirect and
returns the standard not-found page for signed-in users.

## List and detail

Each tab (Active, Completed, Archived) shows a compact goal list beside the
selected goal's full detail, so many goals no longer stack into one long page.

- List rows show the title, status, progress, and a clock icon on the goal
  with an open focus session. On desktop the list scrolls on its own.
- The selection is stored as `?goal=<id>` with the native History API, which
  updates `useSearchParams` without a server request. It survives refreshes
  and can be shared. Without a valid selection, desktop shows the first listed
  goal; phones show the list until a goal is picked, then the detail with an
  "All goals" button.
- Search matches titles, ignoring case. Sort by Newest (default), Target date
  (soonest first, goals without one last), or Progress (highest first). Ties
  fall back to newest. The logic is `filterGoals` in `lib/goal-progress.ts`.
- The detail is rendered by a helper function rather than a nested component,
  so the one-second timer tick does not remount it. Milestones and sessions
  start expanded.
