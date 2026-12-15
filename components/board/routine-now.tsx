"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, Repeat } from "lucide-react";

import { routineNow, type RoutineBlock } from "@/lib/routine";
import { routineTimeLabel } from "@/lib/schedule-calendar";
import { cn } from "@/lib/utils";

const MINUTE_MS = 60_000;

/**
 * The board's glance at the daily routine: what is on now and what is next.
 * Today's full list stays collapsed until asked for.
 */
export function RoutineNow({ items, serverNow }: { items: RoutineBlock[]; serverNow: number }) {
  // Same clock pattern as DayGreeting: hydrate on the server's time, then tick.
  const [now, setNow] = useState(serverNow);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => window.clearInterval(interval);
  }, []);

  if (items.length === 0) {
    return (
      <section aria-label="Daily routine" className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-4">
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <Repeat className="size-4" aria-hidden="true" />No daily routine yet.
        </p>
        <Link href="/user/schedule/routine" className="text-primary text-sm font-medium hover:underline">Set up your routine</Link>
      </section>
    );
  }

  const { today, current, next } = routineNow(items, new Date(now));

  return (
    <section aria-labelledby="routine-now-title" className="bg-card rounded-2xl border px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="routine-now-title" className="flex items-center gap-2 text-sm font-semibold">
          <Repeat className="size-4" aria-hidden="true" />Daily routine
        </h2>
        <Link href="/user/schedule/routine" className="text-muted-foreground text-xs font-medium hover:text-foreground hover:underline">Edit routine</Link>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <RoutineSlot label="Now" block={current} empty="Free time" highlight />
        <RoutineSlot label={next?.tomorrow ? "Next · tomorrow" : "Next"} block={next?.block ?? null} empty="Nothing else planned" />
      </div>
      {today.length > 0 ? (
        <div className="mt-3">
          <button type="button" aria-expanded={expanded} aria-controls="routine-today-list" onClick={() => setExpanded((value) => !value)}
            className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-xs font-medium">
            <ChevronDown className={cn("size-3.5 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
            {expanded ? "Hide today’s routine" : `Show today’s routine (${today.length})`}
          </button>
          {expanded ? (
            <ol id="routine-today-list" className="mt-2 divide-y rounded-lg border">
              {today.map((block) => (
                <li key={block.id} aria-current={block.id === current?.id ? "time" : undefined}
                  className={cn("flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 py-2 text-sm",
                    block.id === current?.id && "bg-primary/5")}>
                  <span className={cn("min-w-0 break-words", block.id === current?.id && "text-primary font-semibold")}>{block.title}</span>
                  <span className="text-muted-foreground font-mono text-xs">{routineTimeLabel(block)}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function RoutineSlot({ label, block, empty, highlight = false }: {
  label: string;
  block: RoutineBlock | null;
  empty: string;
  highlight?: boolean;
}) {
  return (
    <div className={cn("rounded-xl border p-3", highlight && block ? "border-primary/40 bg-primary/5" : "bg-muted/40")}>
      <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">{label}</p>
      {block ? (
        <>
          <p className="mt-1 truncate font-semibold">{block.title}</p>
          <p className="text-muted-foreground font-mono text-xs">{routineTimeLabel(block)}</p>
        </>
      ) : (
        <p className="text-muted-foreground mt-1 text-sm">{empty}</p>
      )}
    </div>
  );
}
