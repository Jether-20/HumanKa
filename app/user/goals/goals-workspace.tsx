"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, ArrowLeft, Check, ChevronDown, Clock3, Flag, Pause, Pencil, Play, Plus, Search, Square, Target, Trash2, Trophy } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mutateGoal } from "@/lib/actions/goals";
import { calendarDayKey } from "@/lib/calendar";
import { applyGoalTimer, filterGoals, focusByYear, focusTime, focusYear, goalCalendarDays, goalProgress, isTimerOperation, sessionMilliseconds, yearPace, type GoalSort } from "@/lib/goal-progress";

type Goal = Prisma.GoalGetPayload<{ include: { milestones: { include: { tasks: true } }; workSessions: true } }>;
type FocusGoal = { year: number; hours: number };
type View = "active" | "completed" | "archived";
type Editor = { kind: "goal"; goal?: Goal } | { kind: "title"; operation: string; goalId: string; itemId?: string; title: string; label: string } | { kind: "focusGoal"; year: number; hours?: number; label: string };
type Confirmation = { operation: string; goalId: string; itemId?: string; title: string; message: string };

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("en", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" }).format(date);
}
function timerLabel(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 3600).toString().padStart(2, "0")}:${Math.floor(seconds / 60 % 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function Modal({ title, children, onClose, pending }: { title: string; children: React.ReactNode; onClose: () => void; pending: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="goal-dialog-title" onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }} className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40">
    <h2 id="goal-dialog-title" className="mb-5 text-xl font-semibold">{title}</h2>{children}
  </dialog>;
}

export function GoalsWorkspace({ goals: serverGoals, focusGoals, serverNow }: { goals: Goal[]; focusGoals: FocusGoal[]; serverNow: number }) {
  const router = useRouter();
  // Timer clicks render immediately; the revalidated server page replaces this
  // projection, and a failed save rolls it back when the transition ends.
  const [goals, applyTimer] = useOptimistic(serverGoals, applyGoalTimer<Goal>);
  const searchParams = useSearchParams();
  const [view, setView] = useState<View>("active");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<GoalSort>("newest");
  const [focusPeriod, setFocusPeriod] = useState<number | "all">(() => focusYear(new Date(serverNow)));
  const [editor, setEditor] = useState<Editor | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const [clock, setClock] = useState({ serverNow, elapsed: 0 });
  const now = clock.serverNow === serverNow ? serverNow + clock.elapsed : serverNow;
  const busy = useRef(false);
  const clockStart = useRef(0);
  const activeGoal = goals.find((goal) => goal.workSessions.some((session) => !session.endedAt));
  const activeSession = activeGoal?.workSessions.find((session) => !session.endedAt);
  useEffect(() => {
    const start = performance.now();
    clockStart.current = start;
    const interval = window.setInterval(() => setClock({ serverNow, elapsed: performance.now() - start }), 1000);
    return () => window.clearInterval(interval);
  }, [serverNow]);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [router]);

  function run(operation: string, goalId?: string, itemId?: string, form = new FormData()) {
    if (busy.current) return;
    busy.current = true;
    setError(""); setNotice("");
    form.set("operation", operation);
    if (goalId) form.set("goalId", goalId);
    if (itemId) form.set("itemId", itemId);
    startTransition(async () => {
      // Server-aligned click time; the server's own timestamp replaces it on confirmation.
      if (goalId && isTimerOperation(operation)) applyTimer({ operation, goalId, now: new Date(serverNow + performance.now() - clockStart.current) });
      try {
        const result = await mutateGoal(form);
        if (!result.ok) { setError(result.error); return; }
        setEditor(null); setConfirmation(null);
        if (operation === "create") setView("active");
        if (operation === "complete") setView("completed");
        setNotice(operation === "complete" ? "Goal completed. Your achievement and work history are saved." : "Changes saved.");
      } catch { setError("Could not connect. Please try again."); }
      finally { busy.current = false; }
    });
  }
  function openEditor(next: Editor) { setError(""); setEditor(next); }
  function confirm(next: Confirmation) { setError(""); setConfirmation(next); }
  const belongs = (goal: Goal, tab: View) => tab === "archived" ? !!goal.archivedAt : !goal.archivedAt && (tab === "completed" ? !!goal.completedAt : !goal.completedAt);
  const visible = goals.filter((goal) => belongs(goal, view));
  const listed = filterGoals(visible, { query, sort });
  // The selection lives in the URL (?goal=) so it survives refreshes and can be
  // shared. Without a match, desktop shows the first listed goal; phones show
  // the list until a goal is picked.
  const requested = searchParams.get("goal");
  const selected = listed.find((goal) => goal.id === requested) ?? listed[0];
  const showDetailOnMobile = !!requested && selected?.id === requested;
  function select(goalId: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (goalId) params.set("goal", goalId);
    else params.delete("goal");
    const search = params.toString();
    // The native History API updates useSearchParams without a server request.
    window.history.pushState(null, "", search ? `?${search}` : window.location.pathname);
  }
  const activeGoals = goals.filter((goal) => belongs(goal, "active"));
  const allTasks = activeGoals.flatMap((goal) => goal.milestones.flatMap((m) => m.tasks));
  const totalFocus = goals.reduce((total, goal) => total + goal.workSessions.reduce((sum, session) => sum + sessionMilliseconds(session, now), 0), 0);

  // Same render-helper reasoning as renderGoal below. Years come from the
  // sessions themselves (Asia/Manila), plus the current year so it is always pickable.
  function renderFocusCard() {
    const sessions = goals.flatMap((goal) => goal.workSessions);
    const yearly = focusByYear(sessions, now);
    const years = [...new Set([focusYear(new Date(now)), ...yearly.keys()])].sort((a, b) => b - a);
    const year = focusPeriod === "all" ? null : focusPeriod;
    const focused = year === null ? totalFocus : yearly.get(year) ?? 0;
    const goalHours = year === null ? undefined : focusGoals.find((goal) => goal.year === year)?.hours;
    const percent = goalHours ? Math.min(100, Math.floor(focused / 3_600_000 / goalHours * 100)) : 0;
    const pace = year !== null && goalHours ? yearPace({ year, goalHours, focusedMs: focused, now }) : null;
    const firstSession = sessions.reduce<Date | null>((first, session) => !first || session.startedAt < first ? session.startedAt : first, null);
    const hours = (value: number) => `${Math.round(value).toLocaleString("en")}h`;
    const editGoal = () => year !== null && openEditor({ kind: "focusGoal", year, hours: goalHours, label: `${year} focus goal` });
    const paceLine = !goalHours ? "" : percent >= 100 ? "Goal reached" : !pace ? `${percent}% of ${hours(goalHours)}`
      : pace.aheadHours >= 0 ? `${percent}% · ahead of pace by ${hours(pace.aheadHours)}` : `${percent}% · ${pace.perDayHours.toFixed(1)}h/day to reach goal`;
    return <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Clock3 className="size-4" />Focus time</div>
        <label><span className="sr-only">Focus time period</span><select value={String(focusPeriod)} onChange={(event) => setFocusPeriod(event.target.value === "all" ? "all" : Number(event.target.value))} className="h-7 rounded-md border bg-background px-1.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring">{years.map((option) => <option key={option} value={option}>{option}</option>)}<option value="all">All time</option></select></label>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{focusTime(focused)}{!!goalHours && <span className="text-base font-normal text-muted-foreground"> / {hours(goalHours)}</span>}</p>
      {year === null ? <p className="mt-1 text-xs text-muted-foreground">{firstSession ? `Since ${dateLabel(firstSession)}` : "No sessions yet"}</p>
        : goalHours ? <>
          {/* The tick marks where steady progress would be by the end of today. */}
          <div role="progressbar" aria-label={`${year} focus goal progress`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="relative mt-3 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />{pace && <span aria-hidden="true" title="Expected by today" className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-foreground/60" style={{ left: `${pace.expectedPercent}%` }} />}</div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{paceLine}</span><Button variant="ghost" size="icon" className="size-6" aria-label={`Edit ${year} focus goal`} disabled={pending} onClick={editGoal}><Pencil className="size-3.5" /></Button></div>
        </> : <Button variant="link" size="sm" className="mt-1 h-auto px-0 text-xs" disabled={pending} onClick={editGoal}><Plus className="size-3.5" />Set a {year} goal</Button>}
    </div>;
  }

  // A render helper, not a component: a component declared here would remount
  // every second with the clock and lose the open state of its <details>.
  function renderGoal(goal: Goal) {
    const progress = goalProgress(goal.milestones, goal.completedAt);
    const readonly = !!goal.completedAt || !!goal.archivedAt;
    const focused = goal.workSessions.reduce((sum, session) => sum + sessionMilliseconds(session, now), 0);
    const days = goalCalendarDays(goal.startDate.toISOString(), calendarDayKey(goal.completedAt ?? new Date(now)));
    const status = goal.completedAt ? "Completed" : goal.startedAt ? "In Progress" : "Not Started";
    return <article key={goal.id} className="overflow-hidden rounded-2xl border bg-card">
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="mb-2 flex items-center gap-2"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{status}</span>{goal.archivedAt && <span className="text-xs text-muted-foreground">Archived</span>}</div><h2 className="break-words text-xl font-semibold">{goal.title}</h2><p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{goal.description}</p></div>
          <div className="flex gap-1">{!readonly && <Button variant="ghost" size="icon" title="Edit goal" aria-label={`Edit ${goal.title}`} onClick={() => openEditor({ kind: "goal", goal })} disabled={pending}><Pencil /></Button>}{goal.archivedAt ? <Button size="sm" variant="outline" disabled={pending} onClick={() => run("restore", goal.id)}>Restore</Button> : <Button variant="ghost" size="icon" title="Archive goal" aria-label={`Archive ${goal.title}`} disabled={pending} onClick={() => confirm({ operation: "archive", goalId: goal.id, title: "Archive goal?", message: "Your progress and history will be preserved. Any open session for this goal will be stopped and saved." })}><Archive /></Button>}<Button variant="ghost" size="icon" title="Delete goal" aria-label={`Delete ${goal.title}`} disabled={pending} onClick={() => confirm({ operation: "delete", goalId: goal.id, title: "Delete goal permanently?", message: `“${goal.title}” and all its milestones, tasks, and work sessions will be permanently deleted. This cannot be undone.` })}><Trash2 className="text-destructive" /></Button></div>
        </div>
        <div><div className="mb-2 flex justify-between gap-3 text-sm"><span>{progress.completed} of {progress.total} tasks completed <span className="text-muted-foreground">· {progress.remaining} remaining</span></span><span className="font-semibold text-primary">{progress.percent}%</span></div><div role="progressbar" aria-label={`${goal.title} progress`} aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress.percent}%` }} /></div></div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground"><span className="flex items-center gap-1.5"><Flag className="size-4" />{goal.milestones.length} milestones</span><span className="flex items-center gap-1.5"><Clock3 className="size-4" />{focusTime(focused)} focus time</span><span>{days} {goal.completedAt ? "days taken" : "days elapsed"}</span></div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground"><span>Started: {dateLabel(goal.startDate)}</span>{goal.targetDate && <span>Target: {dateLabel(goal.targetDate)}</span>}{goal.completedAt && <span>Completed: {dateLabel(goal.completedAt)}</span>}<span>Created: {dateLabel(goal.createdAt)}</span></div>
        {!readonly && <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={pending || !!activeSession} onClick={() => run("start", goal.id)}><Play />Start focus timer</Button><Button size="sm" disabled={pending || !progress.canComplete} title={progress.canComplete ? "Save this completed goal" : "Complete all tasks and mark every milestone complete first"} onClick={() => confirm({ operation: "complete", goalId: goal.id, title: "Complete this goal?", message: "Your completion date, progress, milestones, and focused time will be saved. The goal becomes read-only, and any open session will be stopped." })}><Trophy />Complete goal</Button></div>}
      </div>
      <details open className="group border-t">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-medium sm:px-6">Milestones & work sessions<ChevronDown className="size-4 transition-transform group-open:rotate-180" /></summary>
        <div className="space-y-6 px-5 pb-6 sm:px-6">
          <section className="space-y-3" aria-label="Milestones">
            {!goal.milestones.length && <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">Add your first milestone, then give it a few actionable tasks.</p>}
            {/* Completed milestones sink to the bottom and start collapsed; numbers keep the original order. */}
            {goal.milestones.map((milestone, index) => ({ milestone, number: index + 1 })).sort((a, b) => Number(!!a.milestone.completedAt) - Number(!!b.milestone.completedAt)).map(({ milestone, number }) => <details key={milestone.id} open={!milestone.completedAt} className="group/milestone rounded-xl border p-4">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2"><h3 className="flex min-w-0 items-center gap-2 break-words font-medium"><ChevronDown className="size-4 shrink-0 -rotate-90 transition-transform group-open/milestone:rotate-0" />{milestone.completedAt ? "✓ " : ""}{number}. {milestone.title}</h3><div className="flex items-center gap-1"><span className="mr-2 text-xs text-muted-foreground">{milestone.tasks.filter((task) => task.completedAt).length}/{milestone.tasks.length}</span>{!readonly && <><Button variant="ghost" size="icon" aria-label={`Edit milestone ${milestone.title}`} disabled={pending} onClick={() => openEditor({ kind: "title", operation: "editMilestone", goalId: goal.id, itemId: milestone.id, title: milestone.title, label: "Edit milestone" })}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Delete milestone ${milestone.title}`} disabled={pending} onClick={() => confirm({ operation: "deleteMilestone", goalId: goal.id, itemId: milestone.id, title: "Delete milestone?", message: "This milestone and all its tasks will be permanently deleted. Goal progress will be recalculated." })}><Trash2 /></Button></>}</div></summary>
              <ul className="mt-3 space-y-1">{milestone.tasks.map((task) => <li key={task.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-muted/40"><label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 text-sm"><input type="checkbox" className="size-4 shrink-0 accent-primary" checked={!!task.completedAt} disabled={pending || readonly || !!milestone.completedAt} onChange={(event) => run(event.target.checked ? "checkTask" : "uncheckTask", goal.id, task.id)} /><span className={`break-words ${task.completedAt ? "text-muted-foreground line-through" : ""}`}>{task.title}</span></label>{!readonly && !milestone.completedAt && <div className="flex"><Button size="icon" variant="ghost" disabled={pending} aria-label={`Edit task ${task.title}`} onClick={() => openEditor({ kind: "title", operation: "editTask", goalId: goal.id, itemId: task.id, title: task.title, label: "Edit task" })}><Pencil className="size-3.5" /></Button><Button size="icon" variant="ghost" disabled={pending} aria-label={`Delete task ${task.title}`} onClick={() => confirm({ operation: "deleteTask", goalId: goal.id, itemId: task.id, title: "Delete task?", message: "This task will be permanently deleted. Goal progress will be recalculated." })}><Trash2 className="size-3.5" /></Button></div>}</li>)}</ul>
              {!readonly && <div className="mt-3 flex flex-wrap gap-2">{!milestone.completedAt && <Button variant="ghost" size="sm" disabled={pending} onClick={() => openEditor({ kind: "title", operation: "addTask", goalId: goal.id, itemId: milestone.id, title: "", label: "Add task" })}><Plus />Add task</Button>}<Button variant="outline" size="sm" disabled={pending || (!milestone.completedAt && (!milestone.tasks.length || milestone.tasks.some((task) => !task.completedAt)))} onClick={() => run(milestone.completedAt ? "reopenMilestone" : "completeMilestone", goal.id, milestone.id)}>{milestone.completedAt ? "Reopen milestone" : "Mark milestone complete"}</Button></div>}
            </details>)}
            {!readonly && <Button variant="outline" size="sm" disabled={pending} onClick={() => openEditor({ kind: "title", operation: "addMilestone", goalId: goal.id, title: "", label: "Add milestone" })}><Plus />Add milestone</Button>}
          </section>
          <section aria-label="Work sessions"><h3 className="mb-3 text-sm font-semibold">Work sessions <span className="font-normal text-muted-foreground">· {goal.workSessions.length}</span></h3>{!goal.workSessions.length ? <p className="text-sm text-muted-foreground">Start a focus timer to record your first session.</p> : <ul className="max-h-64 divide-y overflow-auto rounded-lg border px-4">{goal.workSessions.map((session) => <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span>{dateLabel(session.startedAt)} <span className="text-xs text-muted-foreground">{new Intl.DateTimeFormat("en", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(session.startedAt)} · {session.endedAt ? "Saved" : session.runningSince ? "Running" : "Paused"}</span></span><span className="font-mono tabular-nums">{timerLabel(sessionMilliseconds(session, now))}</span></li>)}</ul>}<p className="mt-2 text-xs text-muted-foreground">Dates and session times use Philippine time.</p></section>
        </div>
      </details>
    </article>;
  }

  return <div className="mx-auto max-w-6xl space-y-7">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-2xl font-semibold tracking-tight">Goals</h1><p className="mt-2 text-sm text-muted-foreground">Make a plan. Build momentum. See how far you’ve come.</p></div>
      <Button onClick={() => openEditor({ kind: "goal" })} disabled={pending}><Plus />New goal</Button>
    </header>
    <div className="grid gap-3 sm:grid-cols-3">
      {[{ icon: Target, label: "Active goals", value: activeGoals.length }, { icon: Check, label: "Active goal tasks completed", value: `${allTasks.filter((task) => task.completedAt).length} / ${allTasks.length}` }].map(({ icon: Icon, label, value }) => <div key={label} className="rounded-xl border bg-card p-5"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="size-4" />{label}</div><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p></div>)}
      {renderFocusCard()}
    </div>
    {activeGoal && activeSession && <section aria-label="Active work session" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/30 bg-primary/5 p-5">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-primary">{activeSession.runningSince ? "Currently focusing" : "Session paused"}</p><p className="mt-1 font-medium">{activeGoal.title}</p><p className="mt-1 text-xs text-muted-foreground">Your session stays open until you stop it. Paused time is excluded.</p></div>
      <div className="flex flex-wrap items-center gap-3"><span className="font-mono text-2xl tabular-nums" aria-label="Session duration">{timerLabel(sessionMilliseconds(activeSession, now))}</span><Button variant="outline" disabled={pending} onClick={() => run(activeSession.runningSince ? "pause" : "resume", activeGoal.id, activeSession.id)}>{activeSession.runningSince ? <Pause /> : <Play />}{activeSession.runningSince ? "Pause" : "Resume"}</Button><Button variant="outline" disabled={pending} onClick={() => run("stop", activeGoal.id, activeSession.id)}><Square />Stop</Button></div>
    </section>}
    <div className="flex flex-wrap gap-2" aria-label="Goal views">{(["active", "completed", "archived"] as const).map((tab) => <Button key={tab} variant={view === tab ? "default" : "ghost"} aria-pressed={view === tab} onClick={() => setView(tab)}>{tab[0].toUpperCase() + tab.slice(1)} <span className="opacity-70">{goals.filter((goal) => belongs(goal, tab)).length}</span></Button>)}</div>
    {error && !editor && !confirmation && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
    <p role="status" className="sr-only">{pending ? "Saving changes…" : notice}</p>
    {!visible.length && <div className="rounded-2xl border border-dashed px-6 py-16 text-center"><Target className="mx-auto mb-4 size-9 text-primary" /><h2 className="font-semibold">{view === "active" ? "What do you want to achieve?" : `No ${view} goals yet`}</h2><p className="mt-2 text-sm text-muted-foreground">{view === "active" ? "Start with a goal, break it into milestones, and take it one task at a time." : view === "completed" ? "Your completed goals and their work history will appear here." : "Archived goals keep their progress and can be restored anytime."}</p>{view === "active" && <Button className="mt-5" onClick={() => openEditor({ kind: "goal" })}><Plus />Create your first goal</Button>}</div>}
    {visible.length > 0 && <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
      <aside aria-label="Goal list" className={`${showDetailOnMobile ? "hidden lg:flex" : "flex"} flex-col gap-3 lg:sticky lg:top-6`}>
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1"><span className="sr-only">Search goals</span><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search goals…" className="pl-9" /></label>
          <label><span className="sr-only">Sort goals</span><select value={sort} onChange={(event) => setSort(event.target.value as GoalSort)} className="h-9 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="newest">Newest</option><option value="target">Target date</option><option value="progress">Progress</option></select></label>
        </div>
        {!listed.length ? <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">No goals match “{query.trim()}”.</p> : <ul className="space-y-1.5 overflow-y-auto lg:max-h-[calc(100dvh-14rem)] lg:pr-1">{listed.map((goal) => {
          const progress = goalProgress(goal.milestones, goal.completedAt);
          const current = goal.id === selected?.id;
          const focusing = goal.id === activeGoal?.id;
          return <li key={goal.id}><button type="button" aria-current={current ? "true" : undefined} onClick={() => select(goal.id)} className={`w-full rounded-xl border p-3 text-left transition-colors ${current ? "border-primary/50 bg-primary/5" : "bg-card hover:bg-muted/40"}`}>
            <span className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-sm font-medium">{goal.title}</span>{focusing && <Clock3 className="size-3.5 shrink-0 text-primary" aria-label="Focus session open" />}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{goal.completedAt ? "Completed" : goal.startedAt ? "In Progress" : "Not Started"}</span>
            <span className="mt-2 flex items-center gap-2"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${progress.percent}%` }} /></span><span className="w-9 text-right text-xs font-medium tabular-nums">{progress.percent}%</span></span>
          </button></li>;
        })}</ul>}
      </aside>
      <div className={showDetailOnMobile ? "space-y-3" : "hidden space-y-3 lg:block"}>
        <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => select(null)}><ArrowLeft />All goals</Button>
        {selected ? renderGoal(selected) : <p className="rounded-2xl border border-dashed px-6 py-16 text-center text-sm text-muted-foreground">Select a goal to see its milestones and sessions.</p>}
      </div>
    </div>}
    {editor && <Modal title={editor.kind === "goal" ? editor.goal ? "Edit goal" : "Create a goal" : editor.label} onClose={() => setEditor(null)} pending={pending}>
      <form onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); if (editor.kind === "goal") run(editor.goal ? "edit" : "create", editor.goal?.id, undefined, form); else if (editor.kind === "focusGoal") { form.set("year", String(editor.year)); run("setFocusGoal", undefined, undefined, form); } else run(editor.operation, editor.goalId, editor.itemId, form); }} className="space-y-4">
        {editor.kind === "focusGoal" ? <label className="block space-y-2 text-sm font-medium"><span>Focus hours for {editor.year}</span><Input name="hours" type="number" inputMode="numeric" min={0} max={8784} step={1} autoFocus defaultValue={editor.hours ?? ""} placeholder="1000" /><span className="block text-xs font-normal text-muted-foreground">1,000h is about 2.7 hours a day. Leave empty or enter 0 to remove the goal.</span></label> : <label className="block space-y-2 text-sm font-medium"><span>Title</span><Input name="title" required maxLength={200} autoFocus defaultValue={editor.kind === "goal" ? editor.goal?.title : editor.title} placeholder={editor.kind === "goal" ? "Become a job-ready software engineer" : "What will you accomplish?"} /></label>}
        {editor.kind === "goal" && <><label className="block space-y-2 text-sm font-medium"><span>Description</span><textarea name="description" required maxLength={10000} rows={4} defaultValue={editor.goal?.description} placeholder="What does success look like for you?" className="w-full rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label><div className="grid gap-4 sm:grid-cols-2"><label className="block space-y-2 text-sm font-medium"><span>Start date</span><Input name="startDate" type="date" required defaultValue={editor.goal?.startDate.toISOString().slice(0, 10) ?? calendarDayKey(new Date(now))} /></label><label className="block space-y-2 text-sm font-medium"><span>Target date <span className="font-normal text-muted-foreground">(optional)</span></span><Input name="targetDate" type="date" defaultValue={editor.goal?.targetDate?.toISOString().slice(0, 10) ?? ""} /></label></div></>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" disabled={pending} onClick={() => setEditor(null)}>Cancel</Button><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button></div>
      </form>
    </Modal>}
    {confirmation && <Modal title={confirmation.title} onClose={() => setConfirmation(null)} pending={pending}><p className="text-sm text-muted-foreground">{confirmation.message}</p>{error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}<div className="mt-6 flex justify-end gap-2"><Button variant="outline" disabled={pending} onClick={() => setConfirmation(null)}>Cancel</Button><Button variant={confirmation.operation.startsWith("delete") ? "destructive" : "default"} disabled={pending} onClick={() => run(confirmation.operation, confirmation.goalId, confirmation.itemId)}>{pending ? "Saving…" : confirmation.operation.startsWith("delete") ? "Delete permanently" : confirmation.operation === "archive" ? "Archive goal" : "Complete goal"}</Button></div></Modal>}
  </div>;
}
