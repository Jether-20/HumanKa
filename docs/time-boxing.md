# Time boxing

"Today's Plan" under Schedule turns a brain dump into a few boxes that fit the
day. All days and times are Philippine time (UTC+8).

- **PlanItem** is one brain-dump line. It is not a task, so it never expires.
- **TimeBox** is one attempt at an item on one day. It links to a normal Task
  and Schedule, so the box appears in Week and on the Kanban board.
- An item is waiting while it has no active or completed box. This is derived
  from the linked tasks. Finishing or archiving on the board and deleting
  the schedule therefore work without separate bookkeeping.
- A box not finished on its day stays active on the board past midnight, so its
  item does not return to the waiting list until the user archives it there.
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

## Focus timer

- A focus session belongs to a goal, a time box, or a board task, and one user
  has at most one open session across all three.
- Start moves the task to In Progress. Pause ends the session so another timer
  can start; Continue opens a new one. Actual time is the sum of the sessions.
- Finishing, moving, or deleting the box from any page ends its timer
  (`stopTaskTimer` in `lib/focus-session.ts`).
- Idle and closed-tab rules match goal timers; see `docs/goals-mvp.md`. Reserved
  box time is verified on Today's Plan.
- Box and board task time counts toward the yearly focus hours and all-time total on the Goals
  page, not toward any single goal.
- A finished box shows planned vs. actual time. Without a session it has no
  actual time.

## Board task timer

- Every To Do and In Progress card on the board can be timed (`runTaskTimer` in
  `lib/actions/tasks.ts`). A task that came from Today's Plan uses its time
  box's sessions, so both pages show one total and no time counts twice.
- The timer counts up, or counts down from chosen minutes. `timerTargetMs` on
  the task holds the total focus at which the countdown reaches zero, so it
  survives pausing and refreshing. Null counts up.
- Past zero the timer keeps running as overtime, so no work time is lost.
  `components/countdown-alert.tsx` announces it on any open HumanKa page.
- The focus card above the columns shows the running task, or the last one
  paused while it stays In Progress. Reserved time can be verified there.
- Focus on tasks without a time box has no plan, so it is not in Analytics.

## Analytics

`lib/time-box-insights.ts` adds four measures to the Analytics page. Each needs
5 samples before it shows a number.

- **Consistency:** past days on which every planned item was finished that same
  day, out of
  past days with a plan. Moving or deleting an unfinished box leaves that day
  incomplete, unless the item was planned again and finished the same day.
- **Overruns:** finished boxes whose timed focus exceeded the plan, and the
  median excess. Boxes without a timer, or with unverified idle time, are out.
- **Procrastination:** items finished after their first planned end, or planned
  on two or more days, out of all items finished or planned on several days.
- **Planning accuracy:** the median of actual time divided by the user's guess
  over the last 20 timed boxes. From 1.1× up, Today's Plan offers a longer box.
  Accepting keeps the original guess in `estimateMinutes`, so accepted
  suggestions do not hide the habit they correct.

## Deployment

Apply the migration together with the code; every user query reads the new
`dailyTaskLimit` column:

```sh
npx prisma migrate deploy
npx prisma generate
```
