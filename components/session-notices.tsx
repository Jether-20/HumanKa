"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { verifyFocus } from "@/lib/actions/time-boxing";
import { focusTime } from "@/lib/goal-progress";

type ActionResult = { ok: true } | { ok: false; error: string };
export type Run = (action: () => Promise<ActionResult>, onSuccess?: () => void) => void;
type NoticeSession = { id: string; title: string; elapsedMs: number; pendingMs: number };

export function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

/** A timer left open on something this page no longer lists, and reserved time to verify. */
export function SessionNotices<S extends NoticeSession>({ sessions, left, onStop, pending, run }: {
  sessions: S[]; left: S | undefined; onStop: (session: S) => void; pending: boolean; run: Run;
}) {
  const review = sessions.find((session) => session.pendingMs > 0);
  return (
    <>
      {left && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
          <p>The timer on “{left.title}” is still open, but it is not on today&apos;s list.</p>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => onStop(left)}>Stop timer</Button>
        </div>
      )}
      {review && <VerifyFocus key={review.id} session={review} pending={pending} run={run} />}
    </>
  );
}

function VerifyFocus({ session, pending, run }: { session: NoticeSession; pending: boolean; run: Run }) {
  const [custom, setCustom] = useState(false);
  const verify = (mode: "all" | "none") => run(() => verifyFocus(form({ id: session.id, mode })));
  return (
    <section aria-label="Verify focus time" className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm">
      <p>There was no activity for a while during “{session.title}”. {focusTime(session.pendingMs)} is reserved and not counted yet. Were you really focusing?</p>
      {custom ? (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          run(() => verifyFocus(data));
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
