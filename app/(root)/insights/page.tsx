import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { InsightCard } from "@/components/insights/insight-card";
import { PendingInsights } from "@/components/insights/pending-insights";
import { prisma } from "@/db/prisma";
import { auth } from "@/lib/auth";
import { computeInsights, type Insight } from "@/lib/insights";
import { computeTimeBoxInsights } from "@/lib/time-box-insights";

export const metadata: Metadata = {
  title: "Insights",
};

const isReady = (insight: Insight): insight is Extract<Insight, { ready: true }> =>
  insight.ready;

export default async function InsightsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) redirect("/sign-in");

  const userId = session.user.id;

  // Archived tasks are loaded too. Taking a card off the board does not take it
  // out of the history, and half of what is measured here is about tasks that
  // are already done with.
  const [tasks, events, boxes] = await Promise.all([
    prisma.task.findMany({
      where: { userId },
      select: {
        id: true,
        createdAt: true,
        dueDate: true,
        estimateMinutes: true,
      },
    }),
    prisma.taskEvent.findMany({
      where: { userId },
      select: { taskId: true, type: true, payload: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    // Moved and deleted boxes stay in too: they are part of how planning went.
    prisma.timeBox.findMany({
      where: { userId },
      select: {
        itemId: true,
        date: true,
        plannedStart: true,
        plannedEnd: true,
        estimateMinutes: true,
        createdAt: true,
        task: { select: { status: true, completedAt: true } },
        workSessions: { select: { elapsedMs: true, pendingMs: true } },
      },
    }),
  ]);

  const timeZone = session.user.timeZone ?? "UTC";
  const now = new Date();
  const report = computeInsights({ tasks, events, timeZone, now });
  const insights = [...computeTimeBoxInsights(boxes, now), ...report.insights];

  const ready = insights.filter(isReady);
  const pending = insights.filter(
    (insight): insight is Extract<Insight, { ready: false }> => !insight.ready
  );

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Insights</h1>
        <p className="text-muted-foreground font-mono text-xs">
          {report.historyDays === 0
            ? "no history yet"
            : `${report.historyDays}d of history · ${ready.length} of ${insights.length} ready`}
        </p>
      </div>

      <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-relaxed">
        Every number here is derived from timestamps on your own board and time boxes. Nothing
        is inferred from anything you did not do inside the app.
      </p>

      {events.length === 0 ? (
        <p className="bg-card text-muted-foreground mt-10 rounded-xl border p-6 leading-relaxed">
          The log is empty. Add a task on the board and move it around — these
          numbers are a reading of that history, so they need one first.
        </p>
      ) : null}

      {ready.length > 0 ? (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {ready.map((insight) => (
            <InsightCard key={insight.key} insight={insight} />
          ))}
        </div>
      ) : null}

      <PendingInsights insights={pending} />

      {session.user.timeZone ? null : (
        <p className="text-muted-foreground mt-10 max-w-2xl text-xs leading-relaxed">
          Days and hours are counted in UTC until your browser reports a
          timezone. Reload once and this note goes away.
        </p>
      )}
    </div>
  );
}
