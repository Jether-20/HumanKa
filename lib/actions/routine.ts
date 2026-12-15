"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { createRoutineItemSchema, deleteRoutineItemSchema, updateRoutineItemSchema } from "@/lib/routine-validation";

export type RoutineActionResult = { ok: true } | { ok: false; error: string };

type Guard = { ok: true; userId: string } | { ok: false; error: string };

async function routineUser(): Promise<Guard> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (session.user.role === "admin") return { ok: false, error: "Routines are available to user accounts." };
  return { ok: true, userId: session.user.id };
}

function routineInput(formData: FormData) {
  return {
    title: formData.get("title"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    days: formData.getAll("days"),
  };
}

function revalidateRoutineViews() {
  revalidatePath("/user/schedule/routine");
  revalidatePath("/dashboard");
}

export async function createRoutineItem(formData: FormData): Promise<RoutineActionResult> {
  const user = await routineUser();
  if (!user.ok) return user;
  const parsed = createRoutineItemSchema.safeParse(routineInput(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    await prisma.routineItem.create({ data: { ...parsed.data, userId: user.userId } });
  } catch (error) {
    console.error("[routine:create]", error);
    return { ok: false, error: "Could not save your routine. Please try again." };
  }
  revalidateRoutineViews();
  return { ok: true };
}

export async function updateRoutineItem(formData: FormData): Promise<RoutineActionResult> {
  const user = await routineUser();
  if (!user.ok) return user;
  const parsed = updateRoutineItemSchema.safeParse({ ...routineInput(formData), id: formData.get("id") });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    const { id, ...data } = parsed.data;
    // updateMany scopes the write to the owner in one round trip.
    const updated = await prisma.routineItem.updateMany({ where: { id, userId: user.userId }, data });
    if (!updated.count) return { ok: false, error: "That routine item no longer exists." };
  } catch (error) {
    console.error("[routine:update]", error);
    return { ok: false, error: "Could not update your routine. Please try again." };
  }
  revalidateRoutineViews();
  return { ok: true };
}

export async function deleteRoutineItem(formData: FormData): Promise<RoutineActionResult> {
  const user = await routineUser();
  if (!user.ok) return user;
  const parsed = deleteRoutineItemSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    const deleted = await prisma.routineItem.deleteMany({ where: { id: parsed.data.id, userId: user.userId } });
    if (!deleted.count) return { ok: false, error: "That routine item no longer exists." };
  } catch (error) {
    console.error("[routine:delete]", error);
    return { ok: false, error: "Could not delete your routine. Please try again." };
  }
  revalidateRoutineViews();
  return { ok: true };
}
