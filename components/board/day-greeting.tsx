"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Moon, Sun, Sunset } from "lucide-react";

import { Button } from "@/components/ui/button";
import { buildDayGreeting, manilaMinutes, type DayPeriod } from "@/lib/day-greeting";
import type { Board } from "@/lib/tasks";
import { daysUntilDue, formatDueTime } from "@/lib/task-format";
import { cn } from "@/lib/utils";

const MINUTE_MS = 60_000;

const PERIOD_STYLES: Record<DayPeriod, { icon: typeof Sun; chip: string }> = {
  morning: { icon: Sun, chip: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  afternoon: { icon: Sunset, chip: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300" },
  evening: { icon: Moon, chip: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200" },
};

/**
 * Manila date line built from fixed parts, so the server render and the first
 * client render produce identical text.
 */
function dateLine(now: number): string {
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(now);
  const minutes = manilaMinutes(new Date(now));
  const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return `${date} · ${formatDueTime(time)}`;
}

export function DayGreeting({
  board,
  firstName,
  serverNow,
  tomorrowCount,
  pending,
  onMove,
}: {
  board: Board;
  firstName: string;
  serverNow: number;
  tomorrowCount: number;
  pending: boolean;
  onMove: (id: string, status: "IN_PROGRESS" | "COMPLETED") => void;
}) {
  // Starts at the server's render time to hydrate cleanly, then follows the
  // device clock so the greeting moves from morning to afternoon unattended.
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => window.clearInterval(interval);
  }, []);

  const tasks = [...board.TODO, ...board.IN_PROGRESS, ...board.COMPLETED].map((task) => ({
    id: task.id,
    title: task.title,
    status: task.status as "TODO" | "IN_PROGRESS" | "COMPLETED",
    // An earlier day's time has passed, so an unfinished task counts as anytime.
    dueTime: task.dueDate && daysUntilDue(task.dueDate, new Date(now)) < 0 ? null : task.dueTime,
  }));
  const greeting = buildDayGreeting({ tasks, now: new Date(now), firstName, tomorrowCount });
  const { icon: PeriodIcon, chip } = PERIOD_STYLES[greeting.period];
  const next = greeting.next;
  const percent = greeting.total ? Math.round((greeting.done / greeting.total) * 100) : 0;

  return (
    <section aria-labelledby="day-greeting-title" className="bg-card flex flex-wrap items-center gap-7 rounded-2xl border p-6 sm:p-8">
      <div className="flex min-w-0 flex-[999_1_26rem] flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium", chip)}>
            <PeriodIcon className="size-3.5" aria-hidden="true" />
            {greeting.periodLabel}
          </span>
          <span className="text-muted-foreground font-mono text-xs">{dateLine(now)}</span>
        </div>
        <h1 id="day-greeting-title" className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          {greeting.title}
        </h1>
        <p className="text-muted-foreground max-w-2xl text-base leading-relaxed sm:text-lg">
          {greeting.segments.map((segment, index) => (
            <span
              key={index}
              className={cn(
                segment.tone === "accent" && "text-primary font-semibold",
                segment.tone === "strong" && "text-foreground font-semibold"
              )}
            >
              {segment.text}
            </span>
          ))}
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1.5">
          {next ? (
            <Button
              size="lg"
              className="max-w-full"
              disabled={pending}
              onClick={() => onMove(next.id, next.status === "TODO" ? "IN_PROGRESS" : "COMPLETED")}
            >
              <span className="truncate">{next.status === "TODO" ? `Start ${next.title}` : `Mark ${next.title} done`}</span>
            </Button>
          ) : (
            <Button asChild size="lg">
              <Link href="/user/schedule">{greeting.total ? "View tomorrow’s schedule" : "Plan today’s schedule"}</Link>
            </Button>
          )}
          {next ? (
            <Button asChild size="lg" variant="outline">
              <Link href="/user/schedule">View today’s schedule</Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="bg-muted/50 flex min-w-0 flex-[1_1_20rem] flex-col gap-3.5 rounded-xl p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold">Today&apos;s plan</h2>
          <span className="text-muted-foreground font-mono text-xs">
            {greeting.done} / {greeting.total} done
          </span>
        </div>
        <ul className="grid grid-cols-3 gap-2">
          {greeting.tiles.map((tile) => (
            <li
              key={tile.period}
              aria-current={tile.active ? "time" : undefined}
              className={cn(
                "flex flex-col gap-0.5 rounded-lg border p-3",
                tile.active ? "bg-primary text-primary-foreground border-primary" : "bg-card"
              )}
            >
              <span className="text-xs font-medium">{tile.label}</span>
              <span className="text-2xl leading-tight font-bold tabular-nums">{tile.count}</span>
              <span
                className={cn(
                  "text-xs font-medium",
                  tile.active ? "text-primary-foreground" : tile.done ? "text-primary" : "text-muted-foreground"
                )}
              >
                {tile.sub}
              </span>
            </li>
          ))}
        </ul>
        <div
          role="progressbar"
          aria-label="Tasks done today"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="bg-border h-1.5 overflow-hidden rounded-full"
        >
          <div className="bg-primary h-full rounded-full transition-all" style={{ width: `${percent}%` }} />
        </div>
        {greeting.anytime > 0 ? (
          <p className="text-muted-foreground text-xs">+{greeting.anytime} anytime {greeting.anytime === 1 ? "task" : "tasks"} without a set time</p>
        ) : null}
      </div>
    </section>
  );
}
