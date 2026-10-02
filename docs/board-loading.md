# Board drag response

The board projects a dropped card into its destination immediately with React
`useOptimistic`, including column counts, priority ordering, and completion state.
The Server Action still checks ownership, expiry, and concurrent changes and
writes the status and event together. Its revalidated board becomes authoritative;
rejected or failed requests roll back the projection and display an error.

While a move is saving, dragging and task editing on the board are disabled to
avoid queued duplicate mutations. A visible status announces the pending save.
Display formatters live separately from database queries so client-rendered cards
do not import Prisma.

`moveTask` no longer runs an account-wide expiry sweep before its transaction:
it already rejects expired tasks by date. Board/schedule reads and the existing
cron retain expiry processing. The dashboard also shares the layout's per-render
session lookup. These changes remove redundant work without caching sessions
across requests or weakening transaction checks.

Validation covers immutable optimistic moves, priority ordering, refreshed server
state, ownership, stale writes, expired dates, and completion history. Production
network/database latency has not been benchmarked; immediate feedback does not
mean the database save has already finished.
