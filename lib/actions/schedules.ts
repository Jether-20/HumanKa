"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { createScheduleSchema, deleteScheduleSchema, updateScheduleSchema } from "@/lib/schedule-validation";
import { calendarDayKey } from "@/lib/calendar";
import { expireTasks } from "@/lib/task-expiry";
import { stopBoxTimer } from "@/lib/focus-session";
import { minutes } from "@/lib/routine";
import { hasBoxStarted } from "@/lib/time-boxing";
import type { TaskEventInput } from "@/lib/validators";

export type ScheduleActionResult = { ok: true } | { ok: false; error: string };

function revalidateScheduleViews() {
  revalidatePath("/user/schedule");
  revalidatePath("/dashboard");
}

export async function createSchedule(formData: FormData): Promise<ScheduleActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (session.user.role === "admin") return { ok: false, error: "Schedules are available to user accounts." };

  const parsed = createScheduleSchema.safeParse({
    title: formData.get("title"),
    notes: formData.get("notes"),
    date: formData.get("date"),
    endDate: formData.get("endDate"),
    time: formData.get("time"),
    endTime: formData.get("endTime"),
    priority: formData.get("priority"),
    status: formData.get("status") ?? "TODO",
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    const { endDate, status, ...input } = parsed.data;
    const now = new Date();
    await prisma.schedule.create({
      data: {
        ...input,
        user: { connect: { id: session.user.id } },
        // Store the calendar date without timezone conversion shifting the day.
        date: new Date(`${parsed.data.date}T00:00:00.000Z`),
        task: {
          create: {
            userId: session.user.id,
            title: input.title,
            notes: input.notes,
            priority: input.priority,
            startDate: new Date(`${input.date}T00:00:00.000Z`),
            dueDate: new Date(`${endDate}T00:00:00.000Z`),
            dueTime: input.time,
            position: 0,
            status,
            completedAt: status === "COMPLETED" ? now : null,
            events: {
              create: [
                { userId: session.user.id, type: "CREATED" as const, payload: { title: input.title, status: "TODO", priority: input.priority }, createdAt: now },
                ...(status !== "TODO" ? [{ userId: session.user.id, type: "MOVED" as const, payload: { from: "TODO", to: status }, createdAt: now }] : []),
              ],
            },
          },
        },
      },
    });
  } catch (error) {
    console.error("[schedules]", error);
    return { ok: false, error: "Could not save your schedule. Please try again." };
  }

  revalidateScheduleViews();
  return { ok: true };
}

export async function updateSchedule(formData: FormData): Promise<ScheduleActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (session.user.role === "admin") return { ok: false, error: "Schedules are available to user accounts." };
  const parsed = updateScheduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    const userId = session.user.id;
    await expireTasks(new Date(), userId);
    const result = await prisma.$transaction(async (tx): Promise<ScheduleActionResult> => {
      const schedule = await tx.schedule.findFirst({
        where: { id: parsed.data.id, userId, task: { userId, archivedAt: null } },
        include: { task: { include: { timeBox: true } } },
      });
      if (!schedule) return { ok: false, error: "That schedule no longer exists." };
      const task = schedule.task;
      const now = new Date();
      const today = calendarDayKey(now);
      const originalStart = schedule.date.toISOString().slice(0, 10);
      const originalEnd = (task.dueDate ?? task.startDate).toISOString().slice(0, 10);
      if (task.status === "MISSED" || originalEnd < today) {
        return { ok: false, error: "Past schedules can only be viewed or deleted." };
      }
      if (task.status === "COMPLETED") {
        return { ok: false, error: "Completed schedules can only be viewed or deleted." };
      }
      const { title, notes, date, endDate, time, endTime, priority, status } = parsed.data;
      if ((date !== originalStart && date < today) || endDate < today) {
        return { ok: false, error: "Choose dates from today onwards, or keep the original start date." };
      }

      const events: TaskEventInput[] = [];
      if (title !== task.title) events.push({ type: "RENAMED", payload: { from: task.title, to: title } });
      if (notes !== task.notes) events.push({ type: "NOTES_CHANGED", payload: { fromLength: task.notes?.length ?? 0, toLength: notes?.length ?? 0 } });
      if (date !== originalStart || endDate !== originalEnd) {
        events.push({ type: "DUE_DATE_CHANGED", payload: { from: originalEnd, to: endDate, fromStartDate: originalStart, toStartDate: date } });
      }
      if (time !== task.dueTime || endTime !== schedule.endTime) {
        events.push({ type: "DUE_TIME_CHANGED", payload: { from: task.dueTime, to: time, fromEndTime: schedule.endTime, toEndTime: endTime } });
      }
      if (priority !== task.priority) events.push({ type: "PRIORITY_CHANGED", payload: { from: task.priority, to: priority } });
      if (status !== task.status) events.push({ type: "MOVED", payload: { from: task.status, to: status } });
      if (!events.length) return { ok: true };

      const startDate = new Date(`${date}T00:00:00.000Z`);
      const updated = await tx.task.updateMany({
        where: { id: task.id, userId, archivedAt: null, updatedAt: task.updatedAt, status: task.status },
        data: {
          title, notes, priority, status, startDate,
          dueDate: new Date(`${endDate}T00:00:00.000Z`), dueTime: time,
          completedAt: status === task.status ? task.completedAt : status === "COMPLETED" ? now : null,
        },
      });
      if (!updated.count) return { ok: false, error: "This schedule changed. Refresh and try again." };
      await tx.schedule.update({
        where: { id: schedule.id, userId },
        data: { title, notes, date: startDate, time, endTime, priority },
      });
      // A time box's plan follows edits only until it starts; afterwards the
      // original plan stays, so analytics compare against what was promised.
      const box = task.timeBox;
      if (box && task.status === "IN_PROGRESS" && status !== task.status) await stopBoxTimer(tx, userId, task.id, now);
      if (box && !hasBoxStarted(task.status, box, now)) {
        await tx.timeBox.update({
          where: { id: box.id, userId },
          data: {
            date: startDate, plannedStart: time, plannedEnd: endTime,
            // A new length is a new guess; only moving the box keeps the old one.
            ...(minutes(endTime) - minutes(time) !== minutes(box.plannedEnd) - minutes(box.plannedStart) ? { estimateMinutes: null } : {}),
          },
        });
      }
      await tx.taskEvent.createMany({
        data: events.map((event) => ({ taskId: task.id, userId, ...event, createdAt: now })),
      });
      return { ok: true };
    });
    revalidateScheduleViews();
    return result;
  } catch (error) {
    console.error("[schedules:update]", error);
    return { ok: false, error: "Could not update your schedule. Please try again." };
  }
}

/** Delete from active views by archiving the linked task; preserve all history. */
export async function deleteSchedule(formData: FormData): Promise<ScheduleActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (session.user.role === "admin") return { ok: false, error: "Schedules are available to user accounts." };
  const parsed = deleteScheduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    const userId = session.user.id;
    await expireTasks(new Date(), userId);
    const result = await prisma.$transaction(async (tx): Promise<ScheduleActionResult> => {
      const schedule = await tx.schedule.findFirst({
        where: { id: parsed.data.id, userId, task: { userId, archivedAt: null } },
        include: { task: { include: { timeBox: true } } },
      });
      if (!schedule) return { ok: false, error: "That schedule no longer exists." };
      const task = schedule.task;
      const now = new Date();
      const updated = await tx.task.updateMany({
        where: { id: task.id, userId, archivedAt: null, updatedAt: task.updatedAt, status: task.status },
        data: { archivedAt: now },
      });
      if (!updated.count) return { ok: false, error: "This schedule changed. Refresh and try again." };
      if (task.timeBox && task.status === "IN_PROGRESS") await stopBoxTimer(tx, userId, task.id, now);
      await tx.taskEvent.create({
        data: { taskId: task.id, userId, type: "ARCHIVED", payload: { status: task.status }, createdAt: now },
      });
      return { ok: true };
    });
    revalidateScheduleViews();
    return result;
  } catch (error) {
    console.error("[schedules:delete]", error);
    return { ok: false, error: "Could not delete your schedule. Please try again." };
  }
}
