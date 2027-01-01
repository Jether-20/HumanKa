"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { prisma } from "@/db/prisma";
import { TaskStatus } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { calendarDayKey } from "@/lib/calendar";
import { startFocusSession, stopTaskTimer, taskSessionsWhere } from "@/lib/focus-session";
import { isUnfinished } from "@/lib/task-lifecycle";
import { focusedMilliseconds } from "@/lib/task-timer";
import {
  archiveTaskSchema,
  continueTaskSchema,
  createTaskSchema,
  moveTaskSchema,
  restoreTaskSchema,
  taskTimerSchema,
  updateTaskSchema,
  type TaskEventInput,
} from "@/lib/validators";

export type ActionResult = { ok: true } | { ok: false; error: string };

const BOARD_PATH = "/dashboard";

function revalidateTaskViews() {
  revalidatePath(BOARD_PATH);
  revalidatePath("/user/schedule");
  revalidatePath("/user/schedule/plan");
}

/** The transaction client handed to `prisma.$transaction(async (tx) => ...)`. */
type TransactionClient = Parameters<
  Parameters<typeof prisma.$transaction>[0]
>[0];

/**
 * Server Actions are reachable by direct POST, not only through the UI, so
 * every one of them re-checks the session rather than trusting the caller. The
 * id returned here is also the ownership filter on every query below: a task
 * that does not match it is reported as missing, never touched.
 */
async function currentUserId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.emailVerified ? session.user.id : null;
}

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function taskInputFromForm(formData: FormData) {
  return {
    title: formString(formData, "title"),
    notes: formString(formData, "notes"),
    dueDate: formString(formData, "dueDate"),
    dueTime: formString(formData, "dueTime"),
    priority: formString(formData, "priority"),
  };
}

/** YYYY-MM-DD for the log, so a due date reads the same as it does on a card. */
function dueDateKey(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

/**
 * Tasks are appended to the end of their column. Positions are only ever read
 * as a relative order, so the gaps a move leaves behind are harmless.
 */
async function nextPosition(
  tx: TransactionClient,
  userId: string,
  status: TaskStatus
): Promise<number> {
  const last = await tx.task.findFirst({
    where: { userId, status, archivedAt: null },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  return (last?.position ?? 0) + 1;
}

/** Append changes to history. */
async function recordEvents(
  tx: TransactionClient,
  taskId: string,
  userId: string,
  events: TaskEventInput[]
): Promise<void> {
  if (events.length === 0) return;

  await tx.taskEvent.createMany({
    data: events.map((event) => ({
      taskId,
      userId,
      type: event.type,
      payload: event.payload,
    })),
  });
}

function failed(error: unknown): ActionResult {
  console.error("[tasks]", error);
  return { ok: false, error: "Could not save that. Please try again." };
}

const EXPIRED: ActionResult = {
  ok: false,
  error: "Your session has expired.",
};

const MISSING: ActionResult = {
  ok: false,
  error: "That task no longer exists.",
};

export async function createTask(formData: FormData): Promise<ActionResult> {
  const userId = await currentUserId();
  if (!userId) return EXPIRED;

  const parsed = createTaskSchema.safeParse(taskInputFromForm(formData));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const input = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const date = input.dueDate ?? new Date(`${calendarDayKey(new Date())}T00:00:00.000Z`);
      const task = await tx.task.create({
        data: {
          userId,
          title: input.title,
          notes: input.notes,
          startDate: date,
          dueDate: date,
          dueTime: input.dueTime,
          priority: input.priority,
          status: TaskStatus.TODO,
          position: await nextPosition(tx, userId, TaskStatus.TODO),
        },
        select: { id: true },
      });

      await recordEvents(tx, task.id, userId, [
        {
          type: "CREATED",
          payload: {
            title: input.title,
            status: TaskStatus.TODO,
            priority: input.priority,
          },
        },
      ]);
    });
  } catch (error) {
    return failed(error);
  }

  revalidateTaskViews();
  return { ok: true };
}

export async function moveTask(formData: FormData): Promise<ActionResult> {
  const userId = await currentUserId();
  if (!userId) return EXPIRED;

  const parsed = moveTaskSchema.safeParse({
    id: formString(formData, "id"),
    status: formString(formData, "status"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const { id, status } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx): Promise<ActionResult> => {
      const task = await tx.task.findFirst({ where: { id, userId, archivedAt: null } });
      if (!task) return MISSING;
      const now = new Date();
      if (task.status === TaskStatus.MISSED) {
        return { ok: false, error: "Missed tasks can only be viewed." };
      }
      if (task.status === status) return { ok: true };

      // Compare-and-set prevents a concurrent status change from being
      // overwritten and keeps the event's previous status truthful.
      const updated = await tx.task.updateMany({
        where: { id, userId, archivedAt: null, status: task.status, updatedAt: task.updatedAt },
        data: {
          status,
          position: await nextPosition(tx, userId, status),
          completedAt: status === TaskStatus.COMPLETED ? now : null,
        },
      });
      if (!updated.count) return { ok: false, error: "This task changed. Refresh and try again." };
      if (task.status === TaskStatus.IN_PROGRESS) await stopTaskTimer(tx, userId, id, now);

      await recordEvents(tx, id, userId, [
        { type: "MOVED", payload: { from: task.status, to: status } },
      ]);
      return { ok: true };
    });
    if (!result.ok) return result;
  } catch (error) {
    return failed(error);
  }

  revalidateTaskViews();
  return { ok: true };
}

export type TaskTimerResult = { ok: true; boxId: string | null } | { ok: false; error: string };

/**
 * Runs the focus timer on a board task. `start` and `set` choose its display:
 * with `minutes` it counts down from there, without it counts up. `continue`
 * keeps the earlier choice. A task planned in Today's Plan is timed through its
 * time box, so both pages share one total; `boxId` tells the caller which.
 */
export async function runTaskTimer(formData: FormData): Promise<TaskTimerResult> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Your session has expired." };

  const parsed = taskTimerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const { id, operation, minutes } = parsed.data;

  let result: TaskTimerResult;
  try {
    result = await prisma.$transaction(async (tx): Promise<TaskTimerResult> => {
      // Same per-user lock as the goal and box timers, so none race for the slot.
      await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const now = new Date();

      // Pausing ends the session. It works on any task, so a timer left on a
      // rescheduled one can still be stopped.
      if (operation === "pause") {
        return (await stopTaskTimer(tx, userId, id, now))
          ? { ok: true, boxId: null }
          : { ok: false, error: "This timer changed. Refresh and try again." };
      }

      const task = await tx.task.findFirst({
        where: { id, userId, archivedAt: null },
        include: { timeBox: { select: { id: true } } },
      });
      if (!task) return { ok: false, error: "That task no longer exists." };
      const active = task.status === TaskStatus.TODO || task.status === TaskStatus.IN_PROGRESS;
      if (!active || dueDateKey(task.startDate)! > calendarDayKey(now)) {
        return { ok: false, error: "Only unfinished tasks on today's board can be timed." };
      }

      const boxId = task.timeBox?.id ?? null;
      if (operation !== "set") {
        const started = await startFocusSession(tx, userId, boxId ? { timeBoxId: boxId } : { taskId: id }, task, now);
        if (!started.ok) return started;
      }
      if (operation !== "continue") {
        // Count down from now: time already focused is added to the target.
        const sessions = minutes ? await tx.goalWorkSession.findMany({ where: taskSessionsWhere(userId, id) }) : [];
        const timerTargetMs = minutes ? focusedMilliseconds(sessions, now.getTime()) + minutes * 60_000 : null;
        await tx.task.update({ where: { id, userId }, data: { timerTargetMs } });
      }
      return { ok: true, boxId };
    });
  } catch (error) {
    console.error("[tasks:timer]", error);
    return { ok: false, error: "Could not save that. Please try again." };
  }

  revalidateTaskViews();
  revalidatePath("/user/goals");
  return result;
}

export async function updateTask(formData: FormData): Promise<ActionResult> {
  const userId = await currentUserId();
  if (!userId) return EXPIRED;

  const parsed = updateTaskSchema.safeParse({
    id: formString(formData, "id"),
    ...taskInputFromForm(formData),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const { id, ...input } = parsed.data;

  try {
    const task = await prisma.task.findFirst({
      where: { id, userId, archivedAt: null },
      select: {
        title: true,
        notes: true,
        status: true,
        dueDate: true,
        dueTime: true,
        priority: true,
        startDate: true,
        updatedAt: true,
        schedule: { select: { id: true } },
      },
    });
    if (!task) return MISSING;
    if (task.schedule) return { ok: false, error: "Schedule details are managed from Schedule." };
    if (task.status === TaskStatus.MISSED) {
      return { ok: false, error: "Missed tasks can only be viewed." };
    }
    if (task.status === TaskStatus.COMPLETED) {
      return { ok: false, error: "Completed tasks can only be viewed." };
    }
    input.dueDate ??= task.dueDate ?? task.startDate;
    // An unfinished task may keep its past date, but not take another one.
    const dueKey = dueDateKey(input.dueDate)!;
    if (dueKey < calendarDayKey(new Date()) && dueKey !== dueDateKey(task.dueDate ?? task.startDate)) {
      return { ok: false, error: "Due date cannot be in the past" };
    }

    // One event per field that actually moved, so a rename and a pushed
    // deadline stay separately countable instead of collapsing into a single
    // "edited" row that no later query can take apart.
    const events: TaskEventInput[] = [];

    if (task.title !== input.title) {
      events.push({
        type: "RENAMED",
        payload: { from: task.title, to: input.title },
      });
    }

    if (task.notes !== input.notes) {
      events.push({
        type: "NOTES_CHANGED",
        payload: {
          fromLength: task.notes?.length ?? 0,
          toLength: input.notes?.length ?? 0,
        },
      });
    }

    if (task.dueDate?.getTime() !== input.dueDate?.getTime()) {
      events.push({
        type: "DUE_DATE_CHANGED",
        payload: {
          from: dueDateKey(task.dueDate),
          to: dueDateKey(input.dueDate),
        },
      });
    }

    if (task.dueTime !== input.dueTime) {
      events.push({
        type: "DUE_TIME_CHANGED",
        payload: { from: task.dueTime, to: input.dueTime },
      });
    }

    if (task.priority !== input.priority) {
      events.push({
        type: "PRIORITY_CHANGED",
        payload: { from: task.priority, to: input.priority },
      });
    }

    if (events.length === 0) return { ok: true };

    const saved = await prisma.$transaction(async (tx) => {
      const updated = await tx.task.updateMany({
        where: { id, userId, archivedAt: null, status: task.status, updatedAt: task.updatedAt },
        data: { ...input, startDate: input.dueDate! },
      });
      if (!updated.count) return false;
      await recordEvents(tx, id, userId, events);
      return true;
    });
    if (!saved) return { ok: false, error: "This task changed. Refresh and try again." };
  } catch (error) {
    return failed(error);
  }

  revalidateTaskViews();
  return { ok: true };
}

/** Brings an unfinished task to today by extending its due date. */
export async function continueTask(formData: FormData): Promise<ActionResult> {
  const userId = await currentUserId();
  if (!userId) return EXPIRED;

  const parsed = continueTaskSchema.safeParse({ id: formString(formData, "id") });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const { id } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx): Promise<ActionResult> => {
      const task = await tx.task.findFirst({ where: { id, userId, archivedAt: null } });
      if (!task) return MISSING;
      const today = calendarDayKey(new Date());
      const from = dueDateKey(task.dueDate ?? task.startDate)!;
      // Already continued, perhaps in another tab, or finished meanwhile.
      if (!isUnfinished(task.status, from, today)) return { ok: true };

      // The first day stays, so a linked schedule keeps the day it was planned for.
      const updated = await tx.task.updateMany({
        where: { id, userId, archivedAt: null, status: task.status, updatedAt: task.updatedAt },
        data: { dueDate: new Date(`${today}T00:00:00.000Z`) },
      });
      if (!updated.count) return { ok: false, error: "This task changed. Refresh and try again." };
      await recordEvents(tx, id, userId, [
        { type: "DUE_DATE_CHANGED", payload: { from, to: today } },
      ]);
      return { ok: true };
    });
    if (!result.ok) return result;
  } catch (error) {
    return failed(error);
  }

  revalidateTaskViews();
  return { ok: true };
}

export async function archiveTask(formData: FormData): Promise<ActionResult> {
  const userId = await currentUserId();
  if (!userId) return EXPIRED;

  const parsed = archiveTaskSchema.safeParse({
    id: formString(formData, "id"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const { id } = parsed.data;

  try {
    const task = await prisma.task.findFirst({
      where: { id, userId, archivedAt: null },
      select: { status: true, startDate: true, dueDate: true, updatedAt: true, schedule: { select: { id: true } } },
    });
    if (!task) return MISSING;
    // A current schedule is deleted from Schedule; an unfinished one is settled on the board.
    const unfinished = isUnfinished(task.status, dueDateKey(task.dueDate ?? task.startDate)!, calendarDayKey(new Date()));
    if (task.schedule && !unfinished) return { ok: false, error: "Schedules are kept in your schedule history." };

    const saved = await prisma.$transaction(async (tx) => {
      const updated = await tx.task.updateMany({
        where: { id, userId, archivedAt: null, status: task.status, updatedAt: task.updatedAt },
        data: { archivedAt: new Date() },
      });
      if (!updated.count) return false;
      if (task.status === TaskStatus.IN_PROGRESS) await stopTaskTimer(tx, userId, id, new Date());

      await recordEvents(tx, id, userId, [
        { type: "ARCHIVED", payload: { status: task.status } },
      ]);
      return true;
    });
    if (!saved) return { ok: false, error: "This task changed. Refresh and try again." };
  } catch (error) {
    return failed(error);
  }

  revalidateTaskViews();
  return { ok: true };
}

/** Undoes archiving. Status, dates, and focused time come back as they were. */
export async function restoreTask(formData: FormData): Promise<ActionResult> {
  const userId = await currentUserId();
  if (!userId) return EXPIRED;

  const parsed = restoreTaskSchema.safeParse({ id: formString(formData, "id") });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const { id } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx): Promise<ActionResult> => {
      // Same per-user lock as planning, so an item cannot be planned again meanwhile.
      await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const task = await tx.task.findFirst({
        where: { id, userId, archivedAt: { not: null } },
        include: { timeBox: { select: { itemId: true } } },
      });
      if (!task) return { ok: false, error: "That task is no longer in the archive." };

      // Archiving a planned task returned its item to the waiting list. An item
      // has at most one active or finished box, so it may have been replaced.
      if (task.timeBox) {
        const replaced = await tx.timeBox.findFirst({
          where: { itemId: task.timeBox.itemId, taskId: { not: id }, task: { OR: [
            { status: TaskStatus.COMPLETED },
            { status: { in: [TaskStatus.TODO, TaskStatus.IN_PROGRESS] }, archivedAt: null },
          ] } },
          select: { id: true },
        });
        if (replaced) return { ok: false, error: "This task was already planned again in Today's Plan." };
      }

      await tx.task.update({ where: { id, userId }, data: { archivedAt: null } });
      await recordEvents(tx, id, userId, [{ type: "RESTORED", payload: { status: task.status } }]);
      return { ok: true };
    });
    if (!result.ok) return result;
  } catch (error) {
    return failed(error);
  }

  revalidateTaskViews();
  revalidatePath("/user/archive");
  return { ok: true };
}
