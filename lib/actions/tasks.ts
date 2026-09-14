"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { prisma } from "@/db/prisma";
import { TaskStatus } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import {
  archiveTaskSchema,
  createTaskSchema,
  moveTaskSchema,
  updateTaskSchema,
  type TaskEventInput,
} from "@/lib/validators";

export type ActionResult = { ok: true } | { ok: false; error: string };

const BOARD_PATH = "/dashboard";

function revalidateTaskViews() {
  revalidatePath(BOARD_PATH);
  revalidatePath("/user/calendar");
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
  return session?.user.id ?? null;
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

/** The only write path into the log. Nothing anywhere updates or deletes a row. */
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
      const task = await tx.task.create({
        data: {
          userId,
          title: input.title,
          notes: input.notes,
          dueDate: input.dueDate,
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
    const task = await prisma.task.findFirst({
      where: { id, userId, archivedAt: null },
      select: { status: true },
    });
    if (!task) return MISSING;

    // Moving a card to the column it is already in is not a state change, so it
    // must not leave a row implying one. A log full of no-ops would quietly
    // distort every number later derived from it.
    if (task.status === status) return { ok: true };

    await prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id },
        data: {
          status,
          position: await nextPosition(tx, userId, status),
          completedAt: status === TaskStatus.COMPLETED ? new Date() : null,
        },
      });

      await recordEvents(tx, id, userId, [
        { type: "MOVED", payload: { from: task.status, to: status } },
      ]);
    });
  } catch (error) {
    return failed(error);
  }

  revalidateTaskViews();
  return { ok: true };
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
      },
    });
    if (!task) return MISSING;
    if (task.status === TaskStatus.COMPLETED) {
      return { ok: false, error: "Completed tasks can only be viewed." };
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

    await prisma.$transaction(async (tx) => {
      await tx.task.update({ where: { id }, data: input });
      await recordEvents(tx, id, userId, events);
    });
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
      select: { status: true },
    });
    if (!task) return MISSING;

    await prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id },
        data: { archivedAt: new Date() },
      });

      await recordEvents(tx, id, userId, [
        { type: "ARCHIVED", payload: { status: task.status } },
      ]);
    });
  } catch (error) {
    return failed(error);
  }

  revalidateTaskViews();
  return { ok: true };
}
