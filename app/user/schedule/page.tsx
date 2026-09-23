import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CalendarDays, Clock } from "lucide-react";

import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { calendarDayKey } from "@/lib/calendar";
import { scheduleDateSchema } from "@/lib/schedule-validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScheduleForm } from "./schedule-form";

export const metadata: Metadata = { title: "Schedule" };

export default async function SchedulePage({ searchParams }: {
  searchParams: Promise<{ date?: string | string[] }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  if (session.user.role === "admin") redirect("/admin/overview");

  const parsedDate = scheduleDateSchema.safeParse((await searchParams).date);
  const date = parsedDate.success ? parsedDate.data : calendarDayKey(new Date());
  const day = new Date(`${date}T00:00:00.000Z`);
  const schedules = await prisma.schedule.findMany({
    where: { userId: session.user.id, date: day },
    orderBy: [{ time: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true, title: true, notes: true, time: true },
  });
  const heading = day.toLocaleDateString("en-PH", {
    weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
  });

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
        <p className="text-muted-foreground mt-2 text-sm">Make time for your day. All times are in Philippine time (UTC+8).</p>
      </header>
      <form action="/user/schedule" className="flex flex-wrap items-end gap-3">
        <div className="space-y-2">
          <Label htmlFor="schedule-day">Choose a date</Label>
          <Input key={date} id="schedule-day" name="date" type="date" defaultValue={date} min="1000-01-01" max="9999-12-31" required />
        </div>
        <Button type="submit" variant="outline">View schedules</Button>
      </form>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="schedule-heading" className="space-y-4">
          <div>
            <h2 id="schedule-heading" className="text-lg font-semibold">{heading}</h2>
            <p className="text-muted-foreground text-sm">{schedules.length} schedule{schedules.length === 1 ? "" : "s"}</p>
          </div>
          {schedules.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <CalendarDays aria-hidden className="text-muted-foreground mx-auto mb-3 size-8" />
              <p className="font-medium">No schedules for this day</p>
              <p className="text-muted-foreground mt-1 text-sm">Create a schedule to plan your time.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {schedules.map((schedule) => (
                <li key={schedule.id} className="bg-card rounded-xl border p-5">
                  <div className="text-brand mb-2 flex items-center gap-2 text-sm font-medium">
                    <Clock aria-hidden className="size-4" />
                    <time dateTime={`${date}T${schedule.time}:00+08:00`}>{schedule.time}</time>
                  </div>
                  <h3 className="break-words font-semibold">{schedule.title}</h3>
                  {schedule.notes && <p className="text-muted-foreground mt-2 whitespace-pre-wrap break-words text-sm">{schedule.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <ScheduleForm key={date} date={date} />
      </div>
    </div>
  );
}
