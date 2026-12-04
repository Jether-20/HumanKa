# Schedule status and daily board

Schedules link one-to-one to a Task. The Task owns status, completion time, and
the end/due date; both the Schedule dropdown and Kanban drag-and-drop use the
same task status and event log. The card shows a status badge; its Edit modal
updates details and status together in one transaction, including the linked
task. Schedule details remain read-only on board cards.

Delete archives the linked task and removes the schedule from Schedule and
Kanban. It retains both records, completion
history, and an ARCHIVED event. Past/MISSED and Completed schedules are
read-only in Schedule (Edit is disabled and the action rejects them) but can be
deleted from these views. No additional database migration is needed for edit
and delete.

- Start and end dates are inclusive Philippine calendar dates (UTC+8).
- Add/Edit has no date inputs. New schedules use the day selected in the
  calendar for both start and end dates. Editing preserves the schedule's
  existing dates, including any multi-day range.
- Start time and End time are required in Add/Edit, in Philippine time. End
  time must be later on the same day. Schedule and Kanban cards show the range.
  Existing schedules keep a null end time until the user supplies one in Edit;
  the migration does not guess an end time. MISSED still occurs at midnight
  after the scheduled day, rather than immediately at the end time.
- Unfinished schedules appear on the board on every day in that range.
- Standalone tasks appear on their due day. An omitted due date defaults to
  today. Existing undated tasks are assigned their Philippine creation day.
- Completed cards leave the board at midnight following completion, or when
  their scheduled date range ends. Their completion events remain available
  in the task event log, including after reopening a task.
- At midnight after the end date, To Do and In Progress become MISSED.
  Completed and archived tasks are unchanged. MISSED is not an accepted user
  input. Past schedules and tasks cannot be reopened through the status action.
- Expiry records a MOVED event at the deadline midnight, even when processing
  occurs later. A single database statement locks, updates, and records each
  task, making repeated/concurrent expiry requests safe.
- Opening Schedule/Board or changing a task reconciles overdue records. Open
  pages refresh at midnight and when resuming a sleeping tab. Rows are retained.

## Schedule navigation performance

- The Schedule layout streams its loading skeleton while the app shell checks
  authentication. The page's loading boundary alone cannot cover layout work.
- The shell and Schedule page share a React-cached session lookup for that
  server render only. Each new request still validates the session.
- The add/edit form and its validation code load when the dialog opens.
  Selecting a day reuses the already grouped week's schedules.
- Overdue reconciliation still finishes before reading schedules so statuses
  and history remain consistent. Live database/network latency still affects
  when the populated calendar arrives; the loading shell is not a timing claim.

## Database and deployment

Apply the pending migrations together with deployment of this application:

```sh
npx prisma migrate deploy
npx prisma generate
```

The migrations add MISSED and Task.startDate, link all existing schedules to
tasks, and preserve their dates, times, notes, and priorities. Existing schedules
initially start and end on their original date. The Task time constraint now
accepts any minute, preserving schedules such as 10:50. Nothing is deleted.
Coordinate deployment if DATABASE_URL is shared with an older app version:
new tasks/schedules now require the new fields.

The end-time migration adds nullable Schedule.endTime with a database check
for valid, ordered times. New and edited schedules require an end time through
the form validation; existing records remain intact.

For unattended expiry on Vercel, set a random CRON_SECRET in the production
environment. vercel.json schedules /api/cron/expire-tasks for 16:00 UTC
(00:00 Philippine time), and the endpoint requires the matching Bearer secret.
Vercel schedules are not guaranteed to execute at the exact minute; the page
and action checks enforce the date boundary independently. See
[Vercel cron management](https://vercel.com/docs/cron-jobs/manage-cron-jobs) and
[scheduling precision](https://vercel.com/docs/cron-jobs/usage-and-pricing).
Other hosts can call the same authenticated endpoint on that daily schedule.

## Verification

The development Prisma singleton is cached with its generated constructor.
Regeneration replaces and disconnects an older instance during hot reload, so
new fields such as endTime are not queried through stale schema metadata.

```sh
npm test
npm run lint
npm run build
npx tsc --noEmit
```

The tests exercise real migrations and expiry SQL in an in-memory PostgreSQL
database (PGlite), plus date validation and authenticated status actions. They
do not connect to DATABASE_URL or modify remote data.
