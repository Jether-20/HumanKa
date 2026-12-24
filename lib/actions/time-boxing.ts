"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { nextBoardDayStart } from "@/lib/board-day";
import { calendarDayKey } from "@/lib/calendar";
import { dayBoxesWhere, openSchedulesWhere, waitingItemsWhere } from "@/lib/day-plan";
import { stopBoxTimer } from "@/lib/focus-session";
import { settleIdleSession, stoppedSession, verifiedSession } from "@/lib/goal-progress";
import { focusVerifySchema } from "@/lib/goal-validation";
import { expireTasks } from "@/lib/task-expiry";
import { busyIntervals, quadrant, quadrantPriority, slotsAreFree, timeOf } from "@/lib/time-boxing";
import { boxTimerSchema, brainDumpSchema, dailyLimitSchema, focusSessionIdSchema, planAnswerSchema, planItemIdSchema, savePlanSchema, timeBoxIdSchema } from "@/lib/time-boxing-validation";

export type PlanActionResult = { ok: true } | { ok: false; error: string };

type Guard = { ok: true; userId: string } | { ok: false; error: string };

const PLAN_PATH = "/user/schedule/plan";

async function planUser(): Promise<Guard> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (session.user.role === "admin") return { ok: false, error: "Planning is available to user accounts." };
  return { ok: true, userId: session.user.id };
}

function revalidatePlanViews() {
  revalidatePath(PLAN_PATH);
  revalidatePath("/user/schedule");
  revalidatePath("/dashboard");
  revalidatePath("/user/goals");
}

function failed(operation: string, error: unknown): PlanActionResult {
  console.error(`[time-boxing:${operation}]`, error);
  return { ok: false, error: "Could not save that. Please try again." };
}

export async function addPlanItems(formData: FormData): Promise<PlanActionResult> {
  const user = await planUser();
  if (!user.ok) return user;
  const parsed = brainDumpSchema.safeParse(formData.get("tasks"));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    // Separate milliseconds keep the typed order when ranking falls back to age.
    const now = Date.now();
    await prisma.planItem.createMany({
      data: parsed.data.map((title, index) => ({ userId: user.userId, title, createdAt: new Date(now + index) })),
    });
  } catch (error) {
    return failed("add", error);
  }
  revalidatePath(PLAN_PATH);
  return { ok: true };
}

export async function answerPlanItem(formData: FormData): Promise<PlanActionResult> {
  const user = await planUser();
  if (!user.ok) return user;
  const parsed = planAnswerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    const { id, question, answer } = parsed.data;
    const updated = await prisma.planItem.updateMany({
      where: { id, userId: user.userId, archivedAt: null },
      data: { [question]: answer },
    });
    if (!updated.count) return { ok: false, error: "That task no longer exists." };
  } catch (error) {
    return failed("answer", error);
  }
  revalidatePath(PLAN_PATH);
  return { ok: true };
}

export async function removePlanItem(formData: FormData): Promise<PlanActionResult> {
  const user = await planUser();
  if (!user.ok) return user;
  const parsed = planItemIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    const updated = await prisma.planItem.updateMany({
      where: { ...waitingItemsWhere(user.userId), id: parsed.data.id },
      data: { archivedAt: new Date() },
    });
    if (!updated.count) return { ok: false, error: "That task is no longer on your waiting list." };
  } catch (error) {
    return failed("remove", error);
  }
  revalidatePath(PLAN_PATH);
  return { ok: true };
}

export async function setDailyTaskLimit(formData: FormData): Promise<PlanActionResult> {
  const user = await planUser();
  if (!user.ok) return user;
  const parsed = dailyLimitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    await prisma.user.update({ where: { id: user.userId }, data: { dailyTaskLimit: parsed.data.limit }, select: { id: true } });
  } catch (error) {
    return failed("limit", error);
  }
  revalidatePath(PLAN_PATH);
  return { ok: true };
}

/** Turns previewed boxes into linked tasks and schedules, re-checking every rule. */
export async function savePlan(boxes: unknown): Promise<PlanActionResult> {
  const user = await planUser();
  if (!user.ok) return user;
  const parsed = savePlanSchema.safeParse(boxes);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { userId } = user;
  try {
    await expireTasks(new Date(), userId);
    const result = await prisma.$transaction(async (tx): Promise<PlanActionResult> => {
      // Serialize planning per user, so two tabs cannot both take the last slot.
      await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const now = new Date();
      const today = new Date(`${calendarDayKey(now)}T00:00:00.000Z`);
      const owner = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { dailyTaskLimit: true } });
      const planned = await tx.timeBox.count({ where: dayBoxesWhere(userId, today) });
      if (planned + parsed.data.length > owner.dailyTaskLimit) {
        return { ok: false, error: `Your daily limit is ${owner.dailyTaskLimit}. You already planned ${planned} today.` };
      }

      const items = await tx.planItem.findMany({
        where: { ...waitingItemsWhere(userId), id: { in: parsed.data.map((box) => box.id) } },
      });
      const byId = new Map(items.map((item) => [item.id, item]));
      if (byId.size !== parsed.data.length) return { ok: false, error: "Your waiting list changed. Refresh and try again." };

      const routine = await tx.routineItem.findMany({ where: { userId } });
      const schedules = await tx.schedule.findMany({ where: openSchedulesWhere(userId, today), select: { time: true, endTime: true } });
      const slots = parsed.data.map(({ id, start, minutes, estimate }) => ({
        id, start, end: start + minutes, estimateMinutes: estimate === minutes ? null : estimate ?? null,
      }));
      if (!slotsAreFree(slots, busyIntervals(routine, schedules, now), now)) {
        return { ok: false, error: "Your free time changed. Check the updated times and confirm again." };
      }

      const rows = [];
      for (const slot of slots) {
        const item = byId.get(slot.id)!;
        const rank = quadrant(item);
        if (rank === null) return { ok: false, error: `Answer both questions for "${item.title}" first.` };
        rows.push({ item, taskId: randomUUID(), priority: quadrantPriority(rank), time: timeOf(slot.start), endTime: timeOf(slot.end), estimateMinutes: slot.estimateMinutes });
      }
      // Four bulk inserts: nested creates would cost several round trips per box.
      await tx.task.createMany({ data: rows.map(({ item, taskId, priority, time }) => ({
        id: taskId, userId, title: item.title, priority, startDate: today, dueDate: today, dueTime: time, position: 0,
      })) });
      await tx.schedule.createMany({ data: rows.map(({ item, taskId, priority, time, endTime }) => ({
        userId, taskId, title: item.title, priority, date: today, time, endTime,
      })) });
      await tx.timeBox.createMany({ data: rows.map(({ item, taskId, time, endTime, estimateMinutes }) => ({
        userId, taskId, itemId: item.id, date: today, plannedStart: time, plannedEnd: endTime, estimateMinutes,
      })) });
      await tx.taskEvent.createMany({ data: rows.map(({ item, taskId, priority }) => ({
        taskId, userId, type: "CREATED" as const, payload: { title: item.title, status: "TODO", priority }, createdAt: now,
      })) });
      return { ok: true };
    });
    // Also after a rejection, so the preview is rebuilt from current data.
    revalidatePlanViews();
    return result;
  } catch (error) {
    return failed("save", error);
  }
}

/** Takes an unfinished box off today; its item waits again, from tomorrow. */
export async function moveBoxToAnotherDay(formData: FormData): Promise<PlanActionResult> {
  const user = await planUser();
  if (!user.ok) return user;
  const parsed = timeBoxIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { userId } = user;
  try {
    await expireTasks(new Date(), userId);
    const result = await prisma.$transaction(async (tx): Promise<PlanActionResult> => {
      const box = await tx.timeBox.findFirst({
        where: { id: parsed.data.id, userId, task: { archivedAt: null, status: { in: ["TODO", "IN_PROGRESS"] } } },
        include: { task: true },
      });
      if (!box) return { ok: false, error: "That box is already finished or moved. Refresh to see it." };
      const { task } = box;
      const now = new Date();
      const updated = await tx.task.updateMany({
        where: { id: task.id, userId, archivedAt: null, status: task.status, updatedAt: task.updatedAt },
        data: { archivedAt: now },
      });
      if (!updated.count) return { ok: false, error: "This task changed. Refresh and try again." };
      if (task.status === "IN_PROGRESS") await stopBoxTimer(tx, userId, task.id, now);
      await tx.taskEvent.create({
        data: { taskId: task.id, userId, type: "ARCHIVED", payload: { status: task.status }, createdAt: now },
      });
      await tx.planItem.update({
        where: { id: box.itemId, userId },
        data: { waitUntil: new Date(`${calendarDayKey(nextBoardDayStart(now))}T00:00:00.000Z`) },
      });
      return { ok: true };
    });
    revalidatePlanViews();
    return result;
  } catch (error) {
    return failed("move", error);
  }
}

/**
 * Starts or pauses the focus timer on a box. Starting moves its task to In
 * Progress. Pausing ends the session, which frees the one timer slot; starting
 * again opens another session, and the box's actual time is their sum.
 * Finishing goes through moveTask, which stops the timer.
 */
export async function runBoxTimer(formData: FormData): Promise<PlanActionResult> {
  const user = await planUser();
  if (!user.ok) return user;
  const parsed = boxTimerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { userId } = user;
  const { id, operation } = parsed.data;
  try {
    const result = await prisma.$transaction(async (tx): Promise<PlanActionResult> => {
      // Same per-user lock as the goal timer, so the two never race for the slot.
      await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const now = new Date();
      const open = await tx.goalWorkSession.findFirst({ where: { userId, endedAt: null } });

      if (operation === "pause") {
        if (open?.timeBoxId !== id) return { ok: false, error: "This timer changed. Refresh and try again." };
        await tx.goalWorkSession.update({ where: { id: open.id }, data: stoppedSession(open, now) });
        return { ok: true };
      }

      const box = await tx.timeBox.findFirst({ where: { id, userId, task: { archivedAt: null } }, include: { task: true } });
      if (!box) return { ok: false, error: "That box no longer exists." };
      const { task } = box;
      const active = task.status === "TODO" || task.status === "IN_PROGRESS";
      if (!active || calendarDayKey(now) !== box.date.toISOString().slice(0, 10)) {
        return { ok: false, error: "Only today's unfinished boxes can be timed." };
      }
      if (open?.runningSince) {
        const settled = settleIdleSession(open, now.getTime(), true);
        // Three idle hours already paused it; otherwise it really is running.
        if (!settled || settled.runningSince) {
          return open.timeBoxId === id ? { ok: true } : { ok: false, error: "Another focus timer is running. Pause or stop it first." };
        }
        await tx.goalWorkSession.update({ where: { id: open.id }, data: settled });
      }
      if (open?.goalId) return { ok: false, error: "A goal session is paused. Stop it on the Goals page first." };
      if (open?.timeBoxId === id) {
        await tx.goalWorkSession.update({ where: { id: open.id }, data: { runningSince: now, lastActivityAt: now } });
      } else {
        // A box paused by closing its tab gives up the slot; its time is saved.
        if (open) await tx.goalWorkSession.update({ where: { id: open.id }, data: { endedAt: now } });
        await tx.goalWorkSession.create({ data: { timeBoxId: id, userId, startedAt: now, runningSince: now, lastActivityAt: now } });
      }
      if (task.status === "TODO") {
        await tx.task.update({ where: { id: task.id, userId }, data: { status: "IN_PROGRESS" } });
        await tx.taskEvent.create({
          data: { taskId: task.id, userId, type: "MOVED", payload: { from: "TODO", to: "IN_PROGRESS" }, createdAt: now },
        });
      }
      return { ok: true };
    });
    revalidatePlanViews();
    return result;
  } catch (error) {
    return failed("timer", error);
  }
}

/** Records how much reserved idle time on a box was real focus. */
export async function verifyBoxFocus(formData: FormData): Promise<PlanActionResult> {
  const user = await planUser();
  if (!user.ok) return user;
  const input = Object.fromEntries(formData);
  const target = focusSessionIdSchema.safeParse(input);
  if (!target.success) return { ok: false, error: target.error.issues[0].message };
  const verify = focusVerifySchema.safeParse(input);
  if (!verify.success) return { ok: false, error: verify.error.issues[0].message };

  const { userId } = user;
  try {
    const result = await prisma.$transaction(async (tx): Promise<PlanActionResult> => {
      await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const session = await tx.goalWorkSession.findFirst({ where: { id: target.data.id, userId, timeBoxId: { not: null } } });
      if (!session || session.pendingMs <= 0) return { ok: false, error: "This time was already verified. Refresh to see it." };
      await tx.goalWorkSession.update({ where: { id: session.id }, data: verifiedSession(session, verify.data, new Date()) });
      return { ok: true };
    });
    revalidatePlanViews();
    return result;
  } catch (error) {
    return failed("verify", error);
  }
}
