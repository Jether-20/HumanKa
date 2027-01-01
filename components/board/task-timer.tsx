"use client";

import { Check, Hourglass, Pause, Play, Settings2, Timer, X } from "lucide-react";
import { useId, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useServerClock } from "@/components/use-server-clock";
import { TaskStatus } from "@/generated/prisma/enums";
import { focusTime, reservedMilliseconds, timerLabel } from "@/lib/goal-progress";
import { focusedMilliseconds, TIMER_MAX_MINUTES, TIMER_PRESET_MINUTES, timerFace, type TaskSession } from "@/lib/task-timer";
import type { BoardTask } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const EXTEND_MINUTES = 5;
const OVER_TEXT = "text-amber-600 dark:text-amber-400";

function useTaskTimer(task: BoardTask, sessions: TaskSession[], serverNow: number) {
  const running = sessions.some((session) => session.runningSince);
  const now = useServerClock(serverNow, running);
  const focused = focusedMilliseconds(sessions, now);
  const reserved = sessions.reduce((sum, session) => sum + reservedMilliseconds(session, now), 0);
  return { running, focused, reserved, face: timerFace(focused, task.timerTargetMs) };
}

/** The timer strip at the bottom of a task card. A finished task shows its total. */
export function TaskTimerRow({ task, sessions, serverNow, pending, onStart, onPause }: {
  task: BoardTask;
  sessions: TaskSession[];
  serverNow: number;
  pending: boolean;
  onStart: () => void;
  onPause: () => void;
}) {
  const { running, focused, face } = useTaskTimer(task, sessions, serverNow);
  const timed = sessions.length > 0;

  if (task.status === TaskStatus.COMPLETED) {
    if (!timed) return null;
    return (
      <p className="text-muted-foreground flex items-center gap-1.5 border-t px-3 py-1.5 text-xs">
        <Timer className="size-3.5" aria-hidden />
        Focused <span className="font-mono tabular-nums">{timerLabel(focused)}</span>
      </p>
    );
  }

  const Icon = face.mode === "up" ? Timer : Hourglass;
  return (
    <div className="flex items-center justify-between gap-2 border-t py-1 pr-1.5 pl-3 text-xs">
      <span className={cn("flex items-center gap-1.5", running && face.mode !== "over" ? "text-primary font-medium" : "text-muted-foreground", face.mode === "over" && OVER_TEXT)}>
        <Icon className="size-3.5" aria-hidden />
        {timed ? <span className="font-mono tabular-nums">{face.label}</span> : "No timer yet"}
        {timed && !running ? " · paused" : ""}
      </span>
      <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" disabled={pending}
        aria-label={`${running ? "Pause" : timed ? "Continue" : "Start"} timer for ${task.title}`}
        onClick={running ? onPause : onStart}>
        {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        {running ? "Pause" : timed ? "Continue" : "Start"}
      </Button>
    </div>
  );
}

/** The large timer shown above the columns once a task is being timed. */
export function FocusCard({ task, sessions, serverNow, pending, onContinue, onPause, onFinish, onChange, onExtend }: {
  task: BoardTask;
  sessions: TaskSession[];
  serverNow: number;
  pending: boolean;
  onContinue: () => void;
  onPause: () => void;
  onFinish: () => void;
  onChange: () => void;
  onExtend: (minutes: number) => void;
}) {
  const { running, focused, reserved, face } = useTaskTimer(task, sessions, serverNow);
  const over = face.mode === "over";
  const caption = over ? `overtime · ${timerLabel(focused)} focused`
    : face.mode === "down" ? `left · ${timerLabel(focused)} focused` : "focused";

  return (
    <section aria-label="Task timer"
      className={cn("flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-2xl border p-5", over ? "border-amber-500/40 bg-amber-500/5" : "border-primary/40 bg-primary/5")}>
      <div className="min-w-0 flex-1 basis-56">
        {/* Only this line is announced, not every tick of the clock. */}
        <p role="status" className={cn("text-xs font-semibold tracking-wider uppercase", over ? OVER_TEXT : "text-primary")}>
          {over ? "Time's up" : running ? "Now focusing" : "Paused"}
        </p>
        <p className="mt-1 line-clamp-2 font-semibold break-words">{task.title}</p>
        {reserved > 0 ? (
          <p className={cn("mt-1 text-xs font-medium", OVER_TEXT)}>{focusTime(reserved)} reserved after an hour without activity. It counts only once you verify it.</p>
        ) : null}
      </div>
      <div>
        <p role="timer" className={cn("font-mono text-4xl font-semibold tabular-nums", over && OVER_TEXT, !running && "opacity-60")}>{face.label}</p>
        <p className="text-muted-foreground mt-1 text-xs tabular-nums">{caption}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {running ? (
          <Button type="button" variant="outline" disabled={pending} onClick={onPause}><Pause />Pause</Button>
        ) : (
          <Button type="button" variant="outline" disabled={pending} onClick={onContinue}><Play />Continue</Button>
        )}
        {over ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => onExtend(EXTEND_MINUTES)}>+{EXTEND_MINUTES} min</Button>
        ) : null}
        <Button type="button" disabled={pending} onClick={onFinish}><Check />Finish</Button>
        <Button type="button" size="icon" variant="ghost" disabled={pending} aria-label="Change timer" title="Change timer" onClick={onChange}><Settings2 /></Button>
      </div>
    </section>
  );
}

/** Chooses how a task's timer runs: counting up, or down from some minutes. */
export function TimerDialog({ ref, task, onChoose }: {
  ref: RefObject<HTMLDialogElement | null>;
  task: BoardTask | null;
  onChoose: (minutes?: number) => void;
}) {
  const titleId = useId();
  const minutesId = useId();

  return (
    <dialog ref={ref} aria-labelledby={titleId}
      className="bg-card text-card-foreground m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border p-0 shadow-2xl backdrop:bg-black/50">
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold">Set the timer</h2>
            <p className="text-muted-foreground mt-1 text-sm break-words">{task?.title}</p>
          </div>
          <form method="dialog">
            <Button type="submit" size="icon" variant="ghost" className="size-8" aria-label="Close"><X className="size-4" /></Button>
          </form>
        </div>

        <Button type="button" variant="outline" className="mt-5 w-full" onClick={() => onChoose()}><Timer />Count up</Button>

        <p className="mt-5 flex items-center gap-2 text-sm font-medium"><Hourglass className="size-4" aria-hidden />Countdown</p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {TIMER_PRESET_MINUTES.map((minutes) => (
            <Button key={minutes} type="button" variant="outline" className="px-0" onClick={() => onChoose(minutes)}>{minutes} min</Button>
          ))}
        </div>
        <form key={task?.id} className="mt-3 flex items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          onChoose(Number(new FormData(event.currentTarget).get("minutes")));
        }}>
          <div className="flex-1 space-y-1">
            <label htmlFor={minutesId} className="text-muted-foreground block text-xs">Custom minutes</label>
            <Input id={minutesId} name="minutes" type="number" inputMode="numeric" min={1} max={TIMER_MAX_MINUTES} step={1} required />
          </div>
          <Button type="submit">Set countdown</Button>
        </form>
      </div>
    </dialog>
  );
}
