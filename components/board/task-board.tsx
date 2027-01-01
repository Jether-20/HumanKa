"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { BoardColumn } from "@/components/board/board-column";
import { DayGreeting } from "@/components/board/day-greeting";
import { FocusCard, TimerDialog } from "@/components/board/task-timer";
import { useServerClock } from "@/components/use-server-clock";
import { useConfirm } from "@/components/confirm-dialog";
import { clearCountdown, setCountdown } from "@/components/countdown-alert";
import { form, SessionNotices, type Run } from "@/components/session-notices";
import { boxTarget, claimTimer, releaseTimer, requestIdleNotifications, taskTarget } from "@/components/timer-auto-pause";
import type { TaskStatus } from "@/generated/prisma/enums";
import { archiveTask, continueTask, moveTask, runTaskTimer } from "@/lib/actions/tasks";
import { archiveBoardTask, continueBoardTask, moveBoardTask, timeBoardTask, type BoardMove } from "@/lib/board-state";
import { calendarDayKey } from "@/lib/calendar";
import { BOARD_COLUMNS } from "@/lib/constants/tasks";
import { applyTaskTimer, focusedMilliseconds, type TaskSession } from "@/lib/task-timer";
import type { Board, BoardTask } from "@/lib/tasks";

type BoardChange = BoardMove | { id: string; dueDate: Date } | { id: string; archived: true } | { id: string; timerTargetMs?: number | null };

function changeBoard(board: Board, change: BoardChange) {
  if ("status" in change) return moveBoardTask(board, change);
  if ("dueDate" in change) return continueBoardTask(board, change);
  if ("archived" in change) return archiveBoardTask(board, change.id);
  return timeBoardTask(board, change);
}

const targetOf = (taskId: string, boxId: string | null) => boxId ? boxTarget(boxId) : taskTarget(taskId);

/**
 * The greeting renders here, not in the page, so it reads the same optimistic
 * board as the columns and its Start button shares the move pipeline.
 */
export function TaskBoard({
  board,
  sessions: savedSessions,
  greeting,
  children,
}: {
  board: Board;
  sessions: TaskSession[];
  greeting: { firstName: string; serverNow: number; tomorrowCount: number };
  /** The board heading, placed between the greeting and the columns. */
  children: React.ReactNode;
}) {
  const [optimisticBoard, changeOptimistically] = useOptimistic(board, changeBoard);
  const [sessions, timeOptimistically] = useOptimistic(savedSessions, applyTaskTimer);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const confirm = useConfirm();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [choosing, setChoosing] = useState<BoardTask | null>(null);
  const { serverNow } = greeting;

  const onBoard = Object.values(optimisticBoard).flat();
  const running = sessions.find((session) => session.runningSince);
  const clock = useServerClock(serverNow, !!running);
  // The focus card follows the running timer, or the last one paused, for as
  // long as its task stays In Progress.
  const inProgress = (session: TaskSession) => optimisticBoard.IN_PROGRESS.find((task) => task.id === session.taskId);
  const shown = running ?? sessions.findLast(inProgress);
  const focused = shown && inProgress(shown);
  const focusedSessions = focused ? sessions.filter((session) => session.taskId === focused.id) : [];

  // Hand a running countdown's end to CountdownAlert, which outlives this page.
  const countdownLeft = focused && running && focused.timerTargetMs !== null
    ? focused.timerTargetMs - focusedMilliseconds(focusedSessions, serverNow) : 0;
  const countdownTitle = focused?.title ?? "";
  const countdownTarget = running ? targetOf(running.taskId, running.boxId) : "";
  useEffect(() => {
    if (countdownLeft > 0) setCountdown({ left: countdownLeft, title: countdownTitle, target: countdownTarget });
    else clearCountdown();
  }, [countdownLeft, countdownTitle, countdownTarget, serverNow]);

  const run = (action: Parameters<Run>[0], onSuccess?: () => void, project?: () => void) => {
    if (pending || saving.current) return;
    saving.current = true;
    setError(null);
    startTransition(async () => {
      // Shown at once; React drops it when the save settles, as with a move.
      project?.();
      try {
        const result = await action();
        if (result.ok) onSuccess?.();
        else setError(result.error);
      } catch {
        setError("Could not save that. Please try again.");
      } finally {
        saving.current = false;
      }
    });
  };

  function runTimer({ id: taskId, title }: BoardTask, operation: "start" | "continue" | "set", minutes?: number) {
    requestIdleNotifications();
    const now = clock.read();
    const focusedMs = focusedMilliseconds(sessions.filter((session) => session.taskId === taskId), now);
    run(async () => {
      const result = await runTaskTimer(form({ id: taskId, operation, ...(minutes ? { minutes: String(minutes) } : {}) }));
      if (result.ok && operation !== "set") claimTimer(targetOf(taskId, result.boxId));
      return result;
    }, undefined, () => {
      changeOptimistically({ id: taskId, ...(operation === "continue" ? {} : { timerTargetMs: minutes ? focusedMs + minutes * 60_000 : null }) });
      if (operation !== "set") timeOptimistically({ operation: "run", taskId, title, now: new Date(now) });
    });
  }

  function pauseTimer(taskId: string) {
    const open = sessions.find((session) => session.taskId === taskId && session.open);
    run(() => runTaskTimer(form({ id: taskId, operation: "pause" })), () => {
      if (open) releaseTimer(targetOf(taskId, open.boxId));
    }, () => timeOptimistically({ operation: "pause", taskId, title: "", now: new Date(clock.read()) }));
  }

  function chooseTimer(task: BoardTask) {
    setChoosing(task);
    dialogRef.current?.showModal();
  }

  function startTimer(task: BoardTask) {
    if (running && running.taskId !== task.id) {
      setError(`Pause “${running.title}” first. Only one timer can run at a time.`);
      return;
    }
    // A task already timed keeps its earlier choice; the focus card can change it.
    if (sessions.some((session) => session.taskId === task.id)) runTimer(task, "continue");
    else chooseTimer(task);
  }

  function onContinue({ id }: BoardTask) {
    run(() => continueTask(form({ id })), undefined, () => {
      changeOptimistically({ id, dueDate: new Date(`${calendarDayKey(new Date())}T00:00:00.000Z`) });
    });
  }

  async function onArchive({ id, title }: BoardTask) {
    if (!(await confirm({
      title: `Archive “${title}”?`,
      message: "It leaves the board and its timer stops. You can restore it from Archive.",
      action: "Archive",
    }))) return;
    run(() => archiveTask(form({ id })), () => {
      if (running?.taskId === id) releaseTimer(targetOf(id, running.boxId));
    }, () => {
      changeOptimistically({ id, archived: true });
      timeOptimistically({ operation: "pause", taskId: id, title, now: new Date(clock.read()) });
    });
  }

  function onMove(id: string, status: TaskStatus) {
    if (pending || saving.current || status === "MISSED") return;
    if (!Object.values(board).some((tasks) => tasks.some((task) => task.id === id && task.status !== status))) return;
    saving.current = true;
    setError(null);
    startTransition(async () => {
      changeOptimistically({ id, status, now: new Date() });
      const data = new FormData();
      data.set("id", id);
      data.set("status", status);
      try {
        const result = await moveTask(data);
        if (!result.ok) setError(result.error);
        else if (running?.taskId === id) releaseTimer(targetOf(id, running.boxId));
      } catch {
        setError("Could not move that task. Please try again.");
      } finally {
        saving.current = false;
      }
      // React removes the optimistic move when the action settles. Success
      // supplies the revalidated server board; failure restores the old board.
    });
  }

  return (
    <div>
      <DayGreeting board={optimisticBoard} {...greeting} pending={pending} onMove={onMove} />
      <div className="mt-9">{children}</div>
      <div className="mt-6 space-y-4 empty:hidden">
        <SessionNotices
          sessions={sessions}
          left={sessions.find((session) => session.open && !onBoard.some((task) => task.id === session.taskId))}
          onStop={(session) => pauseTimer(session.taskId)}
          pending={pending}
          run={run}
        />
        {focused ? (
          <FocusCard
            task={focused}
            sessions={focusedSessions}
            now={clock.now}
            pending={pending}
            onContinue={() => runTimer(focused, "continue")}
            onPause={() => pauseTimer(focused.id)}
            onFinish={() => onMove(focused.id, "COMPLETED")}
            onChange={() => chooseTimer(focused)}
            onExtend={(minutes) => runTimer(focused, "set", minutes)}
          />
        ) : null}
      </div>
      <p role="status" className="text-muted-foreground mt-4 min-h-5 text-xs">
        {pending ? "Saving…" : ""}
      </p>
      {error ? <p role="alert" className="text-destructive text-sm">{error}</p> : null}
      <div className="grid gap-6 overflow-x-auto pb-4 lg:grid-cols-3" aria-busy={pending}>
        {BOARD_COLUMNS.map((column) => (
          <BoardColumn key={column.status} id={column.status.toLowerCase()}
            {...column} tasks={optimisticBoard[column.status]} pending={pending} onMove={onMove}
            timer={{ sessions, now: clock.now, onStart: startTimer, onPause: (task) => pauseTimer(task.id) }}
            unfinished={{ onContinue, onArchive }} />
        ))}
      </div>
      <TimerDialog
        ref={dialogRef}
        task={choosing}
        onChoose={(minutes) => {
          dialogRef.current?.close();
          // Changing the display of a paused timer must not start it.
          if (choosing) runTimer(choosing, sessions.some((session) => session.taskId === choosing.id) ? "set" : "start", minutes);
        }}
      />
    </div>
  );
}
