"use client";

import { useEffect, useState } from "react";
import { Check, Clock, Pause, Play } from "lucide-react";

import { boxTarget, claimTimer, releaseTimer, requestIdleNotifications } from "@/components/timer-auto-pause";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TaskStatus } from "@/generated/prisma/enums";
import { moveTask } from "@/lib/actions/tasks";
import { moveBoxToAnotherDay, runBoxTimer, verifyBoxFocus } from "@/lib/actions/time-boxing";
import { focusTime, reservedMilliseconds, sessionMilliseconds, timerLabel } from "@/lib/goal-progress";
import { formatScheduleTimeRange } from "@/lib/schedule-calendar";
import { ScheduleStatus } from "../schedule-status";

export type TodayBox = { id: string; taskId: string; title: string; status: TaskStatus; time: string; endTime: string; plannedMinutes: number };
export type BoxSession = {
  id: string; boxId: string; title: string; elapsedMs: number; pendingMs: number;
  runningSince: Date | null; lastActivityAt: Date | null; open: boolean;
};
type ActionResult = { ok: true } | { ok: false; error: string };
export type Run = (action: () => Promise<ActionResult>, onSuccess?: () => void) => void;

export function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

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
  // Server-aligned clock, ticking only while this box is being timed.
  const [clock, setClock] = useState({ serverNow, elapsed: 0 });
  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    const interval = window.setInterval(() => setClock({ serverNow, elapsed: performance.now() - start }), 1000);
    return () => window.clearInterval(interval);
  }, [running, serverNow]);
  const now = clock.serverNow === serverNow ? serverNow + clock.elapsed : serverNow;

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

/** Timers left on an earlier day's box, and reserved time to verify. */
export function SessionNotices({ sessions, todayBoxIds, pending, run }: { sessions: BoxSession[]; todayBoxIds: string[]; pending: boolean; run: Run }) {
  const left = sessions.find((session) => session.open && !todayBoxIds.includes(session.boxId));
  const review = sessions.find((session) => session.pendingMs > 0);
  return (
    <>
      {left && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
          <p>The timer on “{left.title}” from an earlier day is still open.</p>
          <Button type="button" size="sm" variant="outline" disabled={pending}
            onClick={() => run(() => runBoxTimer(form({ id: left.boxId, operation: "pause" })), () => releaseTimer(boxTarget(left.boxId)))}>Stop timer</Button>
        </div>
      )}
      {review && <VerifyFocus key={review.id} session={review} pending={pending} run={run} />}
    </>
  );
}

function VerifyFocus({ session, pending, run }: { session: BoxSession; pending: boolean; run: Run }) {
  const [custom, setCustom] = useState(false);
  const verify = (mode: "all" | "none") => run(() => verifyBoxFocus(form({ id: session.id, mode })));
  return (
    <section aria-label="Verify focus time" className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm">
      <p>There was no activity for a while during “{session.title}”. {focusTime(session.pendingMs)} is reserved and not counted yet. Were you really focusing?</p>
      {custom ? (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          run(() => verifyBoxFocus(data));
        }}>
          <input type="hidden" name="id" value={session.id} />
          <input type="hidden" name="mode" value="custom" />
          <label className="space-y-1"><span className="block text-xs">Total hours</span><Input name="hours" type="number" min={0} step={1} defaultValue={Math.floor(session.elapsedMs / 3_600_000)} required className="h-8 w-20" /></label>
          <label className="space-y-1"><span className="block text-xs">Minutes</span><Input name="minutes" type="number" min={0} max={59} step={1} defaultValue={Math.floor(session.elapsedMs / 60_000) % 60} required className="h-8 w-20" /></label>
          <Button type="submit" size="sm" disabled={pending}>Save total</Button>
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setCustom(false)}>Back</Button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={pending} onClick={() => verify("all")}>Count it all</Button>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => verify("none")}>Don&apos;t count it</Button>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setCustom(true)}>Enter my real time</Button>
        </div>
      )}
    </section>
  );
}
