import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { prisma } from "@/db/prisma";
import { calendarDayKey } from "@/lib/calendar";
import { getSession } from "@/lib/session";
import { ArchiveList } from "./archive-list";

export const metadata: Metadata = { title: "Archive" };

const PAGE_SIZE = 30;

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested > 1 && requested <= 10_000 ? requested : 1;
  // One row past the page tells whether there is an older one, without a count query.
  const rows = await prisma.task.findMany({
    where: { userId: session.user.id, archivedAt: { not: null } },
    orderBy: [{ archivedAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE + 1,
    select: {
      id: true, title: true, notes: true, status: true, startDate: true, dueDate: true, archivedAt: true,
      schedule: { select: { id: true } },
      timeBox: { select: { id: true } },
    },
  });
  // Restoring or a typed address can leave a page empty; the first one never lies.
  if (page > 1 && rows.length === 0) redirect("/user/archive");
  const older = rows.length > PAGE_SIZE;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <Link href="/dashboard" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"><ArrowLeft className="size-4" aria-hidden />Board</Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Archive</h1>
        <p className="text-muted-foreground mt-2 text-sm">Tasks you archived and schedules you deleted. Restore one to bring it back with its notes, dates, and focused time.</p>
      </header>
      <ArchiveList
        today={calendarDayKey(new Date())}
        tasks={rows.slice(0, PAGE_SIZE).map(({ startDate, dueDate, archivedAt, schedule, timeBox, ...task }) => ({
          ...task,
          startDate: startDate.toISOString().slice(0, 10),
          dueDate: (dueDate ?? startDate).toISOString().slice(0, 10),
          archivedOn: calendarDayKey(archivedAt!),
          source: timeBox ? "Today's Plan" : schedule ? "Schedule" : null,
        }))}
      />
      {page > 1 || older ? (
        <nav aria-label="Archive pages" className="flex items-center justify-between gap-3">
          {page > 1 ? <Button asChild variant="outline" size="sm"><Link href={`/user/archive?page=${page - 1}`}>Newer</Link></Button> : <span />}
          <span className="text-muted-foreground text-xs">Page {page}</span>
          {older ? <Button asChild variant="outline" size="sm"><Link href={`/user/archive?page=${page + 1}`}>Older</Link></Button> : <span />}
        </nav>
      ) : null}
    </div>
  );
}
