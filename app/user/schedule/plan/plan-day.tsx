"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { CalendarClock, Check, Clock, Loader2, Plus, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TaskStatus } from "@/generated/prisma/enums";
import { moveTask } from "@/lib/actions/tasks";
import { addPlanItems, answerPlanItem, moveBoxToAnotherDay, removePlanItem, savePlan, setDailyTaskLimit } from "@/lib/actions/time-boxing";
import { manilaWeekday, routineForDay, type RoutineBlock } from "@/lib/routine";
import { formatScheduleTimeRange } from "@/lib/schedule-calendar";
import {
  busyIntervals, DAILY_LIMIT_MAX, DEFAULT_BOX_MINUTES, fitBoxes, freeGaps, MAX_BOX_MINUTES, MIN_BOX_MINUTES,
  quadrant, rankItems, timeOf, type RankableItem,
} from "@/lib/time-boxing";
import { ScheduleStatus } from "../schedule-status";

type WaitingItem = RankableItem & { title: string; later: boolean };
type TodayBox = { id: string; taskId: string; title: string; status: TaskStatus; time: string; endTime: string };
type ActionResult = { ok: true } | { ok: false; error: string };
type Run = (action: () => Promise<ActionResult>, onSuccess?: () => void) => void;

const MINUTE_MS = 60_000;
const DURATIONS = [30, 60, 90];
const QUADRANT_LABELS = { 1: "Do first", 2: "Important", 3: "Due soon", 4: "Can wait" } as const;

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function duration(total: number) {
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return hours ? `${hours}h${rest ? ` ${rest}m` : ""}` : `${rest}m`;
}

export function PlanDay({ serverNow, limit, items, boxes, routine, schedules }: {
  serverNow: number;
  limit: number;
  items: WaitingItem[];
  boxes: TodayBox[];
  routine: RoutineBlock[];
  schedules: { time: string; endTime: string | null }[];
}) {
  // Hydrate on the server's time, then tick, so the preview never offers a past start.
  const [clock, setClock] = useState(serverNow);
  useEffect(() => {
    const interval = window.setInterval(() => setClock(Date.now()), MINUTE_MS);
    return () => window.clearInterval(interval);
  }, []);
  const now = new Date(clock);

  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Null follows the suggestion, which keeps updating as questions are answered.
  const [picked, setPicked] = useState<string[] | null>(null);
  const [lengths, setLengths] = useState<Record<string, number>>({});
  const dumpRef = useRef<HTMLFormElement>(null);

  const run: Run = (action, onSuccess) => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) { setError(result.error); return; }
        onSuccess?.();
      } catch {
        setError("Could not save that. Please try again.");
      }
    });
  };

  const slotsLeft = Math.max(0, limit - boxes.length);
  const ranked = rankItems(items);
  const suggested = ranked.filter((item) => !item.later).slice(0, slotsLeft).map((item) => item.id);
  const pickedIds = new Set(picked ?? suggested);
  const chosen = ranked.filter((item) => pickedIds.has(item.id)).slice(0, slotsLeft);
  const chosenIds = chosen.map((item) => item.id);
  const waiting = [...items.filter((item) => quadrant(item) === null), ...ranked.filter((item) => !chosenIds.includes(item.id))];

  const busy = busyIntervals(routine, schedules, now);
  const free = freeGaps(busy, now).reduce((total, gap) => total + gap.end - gap.start, 0);
  const lengthOf = (id: string) => lengths[id] ?? DEFAULT_BOX_MINUTES;
  const validLength = (value: number) => Number.isInteger(value) && value >= MIN_BOX_MINUTES && value <= MAX_BOX_MINUTES;
  const { placed } = fitBoxes(chosen.filter((item) => validLength(lengthOf(item.id))).map((item) => ({ id: item.id, minutes: lengthOf(item.id) })), busy, now);
  const slotFor = new Map(placed.map((slot) => [slot.id, slot]));
  const noRoutineToday = routineForDay(routine, manilaWeekday(now)).length === 0;

  return (
    <div className="space-y-6">
      {noRoutineToday && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          Today has no routine blocks, so work and sleep hours look free.{" "}
          <Link href="/user/schedule/routine" className="font-medium underline underline-offset-4">Add them in Daily Routine</Link> before you plan.
        </p>
      )}
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <form ref={dumpRef} className="bg-card space-y-3 rounded-xl border p-5" onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            run(() => addPlanItems(data), () => dumpRef.current?.reset());
          }}>
            <Label htmlFor="brain-dump" className="text-lg font-semibold">Brain dump</Label>
            <p id="brain-dump-hint" className="text-muted-foreground text-sm">One task per line. Don&apos;t sort, just type.</p>
            <Textarea id="brain-dump" name="tasks" rows={5} required disabled={pending} aria-describedby="brain-dump-hint" placeholder={"Pay the electric bill\nReply to Ana\nFix the portfolio page"} />
            <Button type="submit" disabled={pending}><Plus />Add tasks</Button>
          </form>

          <section aria-labelledby="waiting-heading" className="space-y-3">
            <h2 id="waiting-heading" className="text-lg font-semibold">Waiting list <span className="text-muted-foreground text-sm font-normal">({waiting.length})</span></h2>
            {waiting.length === 0 ? (
              <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">Nothing waiting.</p>
            ) : (
              <ul className="space-y-3">
                {waiting.map((item) => (
                  <WaitingCard key={item.id} item={item} pending={pending} run={run}
                    canPick={chosen.length < slotsLeft} onPick={() => setPicked([...chosenIds, item.id])} />
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section aria-labelledby="suggested-heading" className="bg-card space-y-4 rounded-xl border p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="suggested-heading" className="text-lg font-semibold">Top tasks for today</h2>
                <p className="text-muted-foreground text-sm">{duration(free)} free before midnight, Philippine time</p>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="daily-limit" className="text-xs">Daily limit</Label>
                <select id="daily-limit" value={limit} disabled={pending}
                  onChange={(event) => { const data = form({ limit: event.target.value }); run(() => setDailyTaskLimit(data), () => setPicked(null)); }}
                  className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-md border px-2 text-sm shadow-xs outline-none focus-visible:ring-[3px]">
                  {Array.from({ length: DAILY_LIMIT_MAX }, (_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}
                </select>
              </div>
            </div>

            {chosen.length === 0 ? (
              <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
                {slotsLeft === 0 ? "You reached today's limit. The rest can wait."
                  : ranked.length ? "Nothing chosen. Add a task from the waiting list."
                    : "Answer both questions on a task to get a suggestion."}
              </p>
            ) : (
              <ol className="space-y-3">
                {chosen.map((item) => {
                  const slot = slotFor.get(item.id);
                  const length = lengthOf(item.id);
                  return (
                    <li key={item.id} className="rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words font-semibold">{item.title}</p>
                          {slot ? (
                            <p className="text-brand mt-1 flex items-center gap-1.5 text-sm"><Clock className="size-3.5" aria-hidden />{formatScheduleTimeRange(timeOf(slot.start), timeOf(slot.end))}</p>
                          ) : (
                            <p className="text-destructive mt-1 text-sm">
                              {validLength(length) ? `No free gap of ${duration(length)} left today. Shorten it or let it wait.` : `Enter ${MIN_BOX_MINUTES} to ${MAX_BOX_MINUTES} minutes.`}
                            </p>
                          )}
                        </div>
                        <Button type="button" variant="ghost" size="icon" disabled={pending} aria-label={`Move ${item.title} to the waiting list`}
                          onClick={() => setPicked(chosenIds.filter((id) => id !== item.id))}><X /></Button>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {DURATIONS.map((value) => (
                          <Button key={value} type="button" size="sm" variant={length === value ? "default" : "outline"} aria-pressed={length === value} disabled={pending}
                            onClick={() => setLengths((current) => ({ ...current, [item.id]: value }))}>{value}m</Button>
                        ))}
                        <Input type="number" min={MIN_BOX_MINUTES} max={MAX_BOX_MINUTES} step={5} value={length || ""} disabled={pending} aria-label={`Minutes for ${item.title}`} className="h-8 w-20"
                          onChange={(event) => { const value = event.target.valueAsNumber || 0; setLengths((current) => ({ ...current, [item.id]: value })); }} />
                        <span className="text-muted-foreground text-xs">minutes</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={pending || placed.length === 0}
                onClick={() => run(() => savePlan(placed.map(({ id, start, end }) => ({ id, start, minutes: end - start }))), () => setPicked(null))}>
                {pending ? <Loader2 className="animate-spin" /> : <CalendarClock />}
                {placed.length ? `Box ${placed.length} task${placed.length === 1 ? "" : "s"}` : "Box tasks"}
              </Button>
              {picked && slotsLeft > 0 && <Button type="button" variant="ghost" disabled={pending} onClick={() => setPicked(null)}>Use suggestion</Button>}
            </div>
          </section>

          <section aria-labelledby="boxes-heading" className="space-y-3">
            <h2 id="boxes-heading" className="text-lg font-semibold">Today&apos;s boxes <span className="text-muted-foreground text-sm font-normal">({boxes.length} of {limit})</span></h2>
            {boxes.length === 0 ? (
              <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">No boxes yet today.</p>
            ) : (
              <ol className="space-y-3">
                {boxes.map((box) => (
                  <li key={box.id} className="bg-card rounded-xl border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-brand flex items-center gap-2 text-sm font-medium"><Clock className="size-4" aria-hidden />{formatScheduleTimeRange(box.time, box.endTime)}</span>
                      <ScheduleStatus status={box.status} />
                    </div>
                    <p className="mt-2 break-words font-semibold">{box.title}</p>
                    {(box.status === "TODO" || box.status === "IN_PROGRESS") && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button type="button" size="sm" disabled={pending} aria-label={`Finish ${box.title}`}
                          onClick={() => run(() => moveTask(form({ id: box.taskId, status: "COMPLETED" })))}><Check />Finish</Button>
                        <Button type="button" size="sm" variant="outline" disabled={pending} aria-label={`Move ${box.title} to another day`}
                          onClick={() => run(() => moveBoxToAnotherDay(form({ id: box.id })))}>Move to another day</Button>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function WaitingCard({ item, pending, canPick, run, onPick }: {
  item: WaitingItem;
  pending: boolean;
  canPick: boolean;
  run: Run;
  onPick: () => void;
}) {
  const rank = quadrant(item);
  return (
    <li className="bg-card rounded-xl border p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-semibold">{item.title}</p>
          <p className="text-muted-foreground mt-1 text-xs">
            {[rank ? QUADRANT_LABELS[rank] : "Needs answers", item.later && "Back tomorrow", item.timesPlanned > 0 && `Planned on ${item.timesPlanned} day${item.timesPlanned === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" disabled={pending} aria-label={`Remove ${item.title}`} className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => { if (window.confirm(`Remove "${item.title}" from your waiting list?`)) run(() => removePlanItem(form({ id: item.id }))); }}><Trash2 /></Button>
      </div>
      <div className="mt-3 space-y-2">
        <Question label="Is it due soon?" value={item.dueSoon} disabled={pending} onAnswer={(answer) => run(() => answerPlanItem(form({ id: item.id, question: "dueSoon", answer })))} />
        <Question label="Does it really matter?" value={item.matters} disabled={pending} onAnswer={(answer) => run(() => answerPlanItem(form({ id: item.id, question: "matters", answer })))} />
      </div>
      {rank && <Button type="button" variant="outline" size="sm" className="mt-3" disabled={pending || !canPick} onClick={onPick}><Plus />Do today</Button>}
    </li>
  );
}

function Question({ label, value, disabled, onAnswer }: { label: string; value: boolean | null; disabled: boolean; onAnswer: (answer: "yes" | "no") => void }) {
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <span className="flex gap-1.5">
        {(["yes", "no"] as const).map((answer) => {
          const active = value === (answer === "yes");
          return (
            <Button key={answer} type="button" size="sm" variant={active ? "default" : "outline"} aria-pressed={active} disabled={disabled}
              className="capitalize" onClick={() => onAnswer(answer)}>{answer}</Button>
          );
        })}
      </span>
    </div>
  );
}
