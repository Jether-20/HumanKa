"use client";

import { Check, Clock, Pause, Play } from "lucide-react";

import { form, type Run } from "@/components/session-notices";
import { boxTarget, claimTimer, releaseTimer, requestIdleNotifications } from "@/components/timer-auto-pause";
import { Button } from "@/components/ui/button";
import { useServerClock } from "@/components/use-server-clock";
import type { TaskStatus } from "@/generated/prisma/enums";
import { moveTask } from "@/lib/actions/tasks";
import { moveBoxToAnotherDay, runBoxTimer } from "@/lib/actions/time-boxing";
import { focusTime, reservedMilliseconds, sessionMilliseconds, timerLabel } from "@/lib/goal-progress";
import { formatScheduleTimeRange } from "@/lib/schedule-calendar";
import { ScheduleStatus } from "../schedule-status";

export type TodayBox = { id: string; taskId: string; title: string; status: TaskStatus; time: string; endTime: string; plannedMinutes: number };
export type BoxSession = {
  id: string; boxId: string; title: string; elapsedMs: number; pendingMs: number;
  runningSince: Date | null; lastActivityAt: Date | null; open: boolean;
};

export function duration(total: number) {
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return hours ? `${hours}h${rest ? ` ${rest}m` : ""}` : `${rest}m`;
}

export function BoxCard({ box, sessions, serverNow, pending, run }: {
  box: TodayBox;
  sessions: BoxSession[];
  serverNow: number;
  pending: boolean;
  run: Run;
}) {
  const running = sessions.some((session) => session.runningSince);
  const { now } = useServerClock(serverNow, running);

  const actual = sessions.reduce((sum, session) => sum + sessionMilliseconds(session, now), 0);
  const reserved = sessions.reduce((sum, session) => sum + reservedMilliseconds(session, now), 0);
  const active = box.status === "TODO" || box.status === "IN_PROGRESS";
  const release = () => releaseTimer(boxTarget(box.id));

  return (
    <li className="bg-card rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-brand flex items-center gap-2 text-sm font-medium"><Clock className="size-4" aria-hidden />{formatScheduleTimeRange(box.time, box.endTime)}</span>
        <ScheduleStatus status={box.status} />
      </div>
      <p className="mt-2 break-words font-semibold">{box.title}</p>
      {active && sessions.length > 0 && (
        <p className="mt-2 flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-2xl tabular-nums" aria-label="Focused time">{timerLabel(actual)}</span>
          <span className="text-muted-foreground text-xs">of {duration(box.plannedMinutes)} planned{running ? "" : " · paused"}</span>
        </p>
      )}
      {box.status === "COMPLETED" && <PlannedVsActual planned={box.plannedMinutes} actualMs={sessions.length ? actual : null} />}
      {reserved > 0 && <p className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-400">{focusTime(reserved)} reserved after an hour without activity. It counts only once you verify it.</p>}
      {active && (
        <div className="mt-3 flex flex-wrap gap-2">
          {running ? (
            <Button type="button" size="sm" variant="outline" disabled={pending} aria-label={`Pause ${box.title}`}
              onClick={() => run(() => runBoxTimer(form({ id: box.id, operation: "pause" })), release)}><Pause />Pause</Button>
          ) : (
            <Button type="button" size="sm" variant="outline" disabled={pending} aria-label={`Start ${box.title}`}
              onClick={() => { requestIdleNotifications(); run(() => runBoxTimer(form({ id: box.id, operation: "start" })), () => claimTimer(boxTarget(box.id))); }}><Play />{sessions.length ? "Continue" : "Start"}</Button>
          )}
          <Button type="button" size="sm" disabled={pending} aria-label={`Finish ${box.title}`}
            onClick={() => run(() => moveTask(form({ id: box.taskId, status: "COMPLETED" })), release)}><Check />Finish</Button>
          <Button type="button" size="sm" variant="ghost" disabled={pending} aria-label={`Move ${box.title} to another day`}
            onClick={() => run(() => moveBoxToAnotherDay(form({ id: box.id })), release)}>Move to another day</Button>
        </div>
      )}
    </li>
  );
}

function PlannedVsActual({ planned, actualMs }: { planned: number; actualMs: number | null }) {
  if (actualMs === null) {
    return <p className="text-muted-foreground mt-2 text-sm">Planned {duration(planned)} · finished without the timer</p>;
  }
  const actual = Math.round(actualMs / 60_000);
  const over = actual - planned;
  return (
    <p className="mt-2 text-sm">
      Planned {duration(planned)} · Actual {duration(actual)}{" "}
      <span className={over > 0 ? "font-medium text-amber-600 dark:text-amber-400" : "text-muted-foreground"}>
        ({over > 0 ? `${duration(over)} over` : over < 0 ? `${duration(-over)} under` : "right on time"})
      </span>
    </p>
  );
}
