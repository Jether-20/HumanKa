"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { createScheduleSchema } from "@/lib/schedule-validation";

export type ScheduleActionResult = { ok: true } | { ok: false; error: string };

export async function createSchedule(formData: FormData): Promise<ScheduleActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (session.user.role === "admin") return { ok: false, error: "Schedules are available to user accounts." };

  const parsed = createScheduleSchema.safeParse({
    title: formData.get("title"),
    notes: formData.get("notes"),
    date: formData.get("date"),
    time: formData.get("time"),
    priority: formData.get("priority"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    await prisma.schedule.create({
      data: {
        ...parsed.data,
        userId: session.user.id,
        // Store the calendar date without timezone conversion shifting the day.
        date: new Date(`${parsed.data.date}T00:00:00.000Z`),
      },
    });
  } catch (error) {
    console.error("[schedules]", error);
    return { ok: false, error: "Could not save your schedule. Please try again." };
  }

  revalidatePath("/user/schedule");
  return { ok: true };
}
