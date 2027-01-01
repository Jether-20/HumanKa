# Board greeting

The top of `/dashboard` greets the user by first name and summarizes today's
board: "Good morning, Jether! You have 4 tasks today — 2 this morning. First up
is Gym workout at 9:00 AM." Beside it, Today's plan shows morning, afternoon,
and evening task counts with a progress bar.

Scheduled tasks already reach the board on their own date through the linked
task each schedule owns; the greeting only reads the board.

## Rules

- Times are Asia/Manila wall-clock, like the board. Morning is 5:00–11:59,
  afternoon 12:00–17:59, evening 18:00–4:59.
- A task's period comes from its `dueTime` (a schedule's start time). Before
  5:00 AM counts as morning, the start of that date. Tasks without a time count
  in today's totals and appear as "+N anytime", not in a period tile.
- After midnight and before 5:00 AM the greeting says "Good evening", and every
  tile is still ahead.
- The next task is the one in progress, else the earliest open task. "N minutes
  from now" appears only within two hours of its start.
- The primary action starts the next task or marks the in-progress one done,
  through the board's optimistic move pipeline. With nothing open it links to
  Schedule. Unfinished tasks from earlier days count, without their old time.
- "All done" mentions how many open tasks are on tomorrow's board.

The logic lives in `lib/day-greeting.ts` (tests: `tests/day-greeting.test.mjs`).
The client re-runs it every minute, so the period changes without a refresh;
the first render uses the server's time so hydration matches. Tomorrow's count
is one query run alongside `getBoard`.
