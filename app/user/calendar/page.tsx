import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { calendarDayKey, calendarMonth, groupCalendarTasks } from "@/lib/calendar";
import { getCalendarTasks } from "@/lib/tasks";
import { CalendarView } from "./calendar-view";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");

  const now = new Date();
  const month = calendarMonth((await searchParams).month, now);
  const tasks = await getCalendarTasks(session.user.id, month);

  return (
    <CalendarView
      key={month}
      month={month}
      today={calendarDayKey(now)}
      days={groupCalendarTasks(tasks)}
    />
  );
}
