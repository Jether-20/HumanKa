# Time boxing

"Today's Plan" under Schedule turns a brain dump into a few boxes that fit the
day. All days and times are Philippine time (UTC+8).

- **PlanItem** is one brain-dump line. It is not a task, so it never expires.
- **TimeBox** is one attempt at an item on one day. It links to a normal Task
  and Schedule, so the box appears in Week and on the Kanban board.
- An item is waiting while it has no active or completed box. This is derived
  from the linked tasks. Finishing on the board, deleting the schedule, and
  midnight expiry therefore all work without separate bookkeeping.
- Ranking: due and matters, matters, due, neither. Ties go to the item planned
  on the most days, then the oldest. Items need both answers to be suggested.
- Busy time is today's Daily Routine, last night's overnight blocks, and open
  schedules. A legacy schedule without an end time holds one hour.
- Boxes end by 23:59. The server rechecks the limit, overlaps, and free time
  under a per-user lock before saving.
- "Move to another day" archives today's task and stops suggesting the item
  until tomorrow.
- Editing a box's schedule updates its planned times only until it starts.
  After that the original plan is kept for analytics.

Apply the migration together with the code; every user query reads the new
`dailyTaskLimit` column:

```sh
npx prisma migrate deploy
npx prisma generate
```
