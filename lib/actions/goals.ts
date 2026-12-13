"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { calendarDayKey } from "@/lib/calendar";
import { focusGoalSchema, focusVerifySchema, goalCommandSchema, goalInputSchema, goalTitleSchema } from "@/lib/goal-validation";
import { goalProgress, sessionMilliseconds, settleIdleSession } from "@/lib/goal-progress";

class GoalError extends Error {}
export type GoalActionResult = { ok: true } | { ok: false; error: string };

export async function mutateGoal(form: FormData): Promise<GoalActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (session.user.role === "admin") return { ok: false, error: "Goals are available to user accounts." };
  const input = Object.fromEntries(form);
  const command = goalCommandSchema.safeParse(input);
  if (!command.success) return { ok: false, error: "Invalid goal action. Refresh and try again." };
  const { operation, goalId, itemId } = command.data;
  try {
    await prisma.$transaction(async (tx) => {
      const userId = session.user.id;
      // Serialize all goal writes for this owner, including requests from other tabs.
      // This protects completion checks and timer transitions from concurrent edits.
      await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const now = new Date();
      const today = calendarDayKey(now);
      function title() {
        const parsed = goalTitleSchema.safeParse(input.title);
        if (!parsed.success) throw new GoalError(parsed.error.issues[0].message);
        return parsed.data;
      }
      function details() {
        const parsed = goalInputSchema.safeParse(input);
        if (!parsed.success) throw new GoalError(parsed.error.issues[0].message);
        return {
          title: parsed.data.title, description: parsed.data.description,
          startDate: new Date(`${parsed.data.startDate}T00:00:00Z`),
          targetDate: parsed.data.targetDate ? new Date(`${parsed.data.targetDate}T00:00:00Z`) : null,
        };
      }
      if (operation === "create") {
        await tx.goal.create({ data: { ...details(), userId } });
        return;
      }
      if (operation === "setFocusGoal") {
        const parsed = focusGoalSchema.safeParse(input);
        if (!parsed.success) throw new GoalError(parsed.error.issues[0].message);
        const { year, hours } = parsed.data;
        // Zero hours clears the target, so the card offers to set one again.
        if (hours === 0) await tx.focusYearGoal.deleteMany({ where: { userId, year } });
        else await tx.focusYearGoal.upsert({ where: { userId_year: { userId, year } }, create: { userId, year, hours }, update: { hours } });
        return;
      }
      if (!goalId) throw new GoalError("Choose a goal.");
      const goal = await tx.goal.findFirst({ where: { id: goalId, userId } });
      if (!goal) throw new GoalError("This goal no longer exists.");
      // Loaded only by the operations that read them, so timer, edit and archive
      // actions skip two database round trips. Still inside the locked transaction.
      const loadMilestones = () => tx.goalMilestone.findMany({ where: { goalId }, include: { tasks: true } });
      const openSession = await tx.goalWorkSession.findFirst({ where: { userId, endedAt: null } });
      // Any goal action means the user is here: reserve idle time up to now
      // before the operation reads the session.
      const settled = openSession && settleIdleSession(openSession, now.getTime(), true);
      if (openSession && settled) {
        await tx.goalWorkSession.update({ where: { id: openSession.id }, data: settled });
        Object.assign(openSession, settled);
      }
      async function stopSession() {
        if (openSession && openSession.goalId === goalId) {
          await tx.goalWorkSession.update({ where: { id: openSession.id }, data: {
            elapsedMs: sessionMilliseconds(openSession, now.getTime()), runningSince: null, endedAt: now,
          } });
        }
      }
      if (operation === "delete") {
        await tx.goal.delete({ where: { id: goalId } });
        return;
      }
      if (operation === "archive") {
        await stopSession();
        await tx.goal.update({ where: { id: goalId }, data: { archivedAt: now } });
        return;
      }
      if (operation === "restore") {
        await tx.goal.update({ where: { id: goalId }, data: { archivedAt: null } });
        return;
      }
      if (operation === "verifyFocus") {
        // Allowed on completed and archived goals too: a session can be stopped with time still reserved.
        const parsed = focusVerifySchema.safeParse(input);
        if (!parsed.success) throw new GoalError(parsed.error.issues[0].message);
        const target = openSession?.id === itemId ? openSession : await tx.goalWorkSession.findFirst({ where: { id: itemId, goalId, userId } });
        if (!target || target.pendingMs <= 0) throw new GoalError("This time was already verified. Refresh to see it.");
        const counted = sessionMilliseconds(target, now.getTime());
        const verify = parsed.data;
        const total = verify.mode === "custom" ? Math.min(counted + target.pendingMs, (verify.hours * 60 + verify.minutes) * 60_000)
          : verify.mode === "all" ? counted + target.pendingMs : counted;
        // A running session keeps running: its live segment is folded into the verified total.
        await tx.goalWorkSession.update({ where: { id: target.id }, data: {
          elapsedMs: total, pendingMs: 0, ...(target.runningSince ? { runningSince: now, lastActivityAt: now } : {}),
        } });
        return;
      }
      if (goal.archivedAt || goal.completedAt) throw new GoalError("Completed and archived goals are read-only. Restore an archived goal to continue.");
      if (operation === "edit") {
        const data = details();
        if (goal.startedAt && data.startDate.toISOString().slice(0, 10) > calendarDayKey(goal.startedAt)) {
          throw new GoalError("Start date cannot be later than the first recorded work.");
        }
        await tx.goal.update({ where: { id: goalId }, data });
        return;
      }
      if (["start", "resume", "complete", "completeMilestone", "checkTask"].includes(operation) && goal.startDate.toISOString().slice(0, 10) > today) {
        throw new GoalError("This goal starts in the future. Edit its start date to begin today.");
      }
      async function markStarted() {
        if (!goal!.startedAt) await tx.goal.update({ where: { id: goalId }, data: { startedAt: now } });
      }
      if (operation === "complete") {
        if (!goalProgress(await loadMilestones()).canComplete) throw new GoalError("Complete every task and mark every milestone complete first.");
        await stopSession();
        await tx.goal.update({ where: { id: goalId }, data: { completedAt: now, startedAt: goal.startedAt ?? now } });
        return;
      }
      if (operation === "start") {
        if (openSession) throw new GoalError("Stop your current work session before starting another goal timer.");
        await tx.goalWorkSession.create({ data: { goalId, userId, startedAt: now, runningSince: now, lastActivityAt: now } });
        await markStarted();
        return;
      }
      if (["pause", "resume", "stop"].includes(operation)) {
        if (!openSession || openSession.goalId !== goalId || openSession.id !== itemId) throw new GoalError("This timer changed. Refresh and try again.");
        if (operation === "stop") await stopSession();
        if (operation === "pause" && openSession.runningSince) {
          await tx.goalWorkSession.update({ where: { id: openSession.id }, data: { elapsedMs: sessionMilliseconds(openSession, now.getTime()), runningSince: null } });
        }
        if (operation === "resume" && !openSession.runningSince) {
          await tx.goalWorkSession.update({ where: { id: openSession.id }, data: { runningSince: now, lastActivityAt: now } });
        }
        return;
      }
      if (operation === "addMilestone") {
        await tx.goalMilestone.create({ data: { goalId, title: title() } });
        return;
      }
      const taskOperation = ["editTask", "deleteTask", "checkTask", "uncheckTask"].includes(operation);
      const milestone = (await loadMilestones()).find((m) => taskOperation ? m.tasks.some((t) => t.id === itemId) : m.id === itemId);
      if (!milestone) throw new GoalError("This milestone or task no longer exists.");
      if (operation === "editMilestone") await tx.goalMilestone.update({ where: { id: milestone.id }, data: { title: title() } });
      else if (operation === "deleteMilestone") await tx.goalMilestone.delete({ where: { id: milestone.id } });
      else if (operation === "completeMilestone") {
        if (!milestone.tasks.length || milestone.tasks.some((task) => !task.completedAt)) throw new GoalError("Complete all tasks in this milestone first.");
        await tx.goalMilestone.update({ where: { id: milestone.id }, data: { completedAt: now } });
        await markStarted();
      } else if (operation === "reopenMilestone") {
        await tx.goalMilestone.update({ where: { id: milestone.id }, data: { completedAt: null } });
      } else {
        if (milestone.completedAt) throw new GoalError("Reopen this milestone before changing its tasks.");
        if (operation === "addTask") await tx.goalTask.create({ data: { milestoneId: milestone.id, title: title() } });
        else if (operation === "editTask") await tx.goalTask.update({ where: { id: itemId }, data: { title: title() } });
        else if (operation === "deleteTask") await tx.goalTask.delete({ where: { id: itemId } });
        else if (operation === "checkTask" || operation === "uncheckTask") {
          await tx.goalTask.update({ where: { id: itemId }, data: { completedAt: operation === "checkTask" ? now : null } });
          if (operation === "checkTask") await markStarted();
        }
      }
    });
    revalidatePath("/user/goals");
    return { ok: true };
  } catch (error) {
    if (error instanceof GoalError) return { ok: false, error: error.message };
    console.error("[goals]", error);
    return { ok: false, error: "Could not save this change. Refresh and try again." };
  }
}
