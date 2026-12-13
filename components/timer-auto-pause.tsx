"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { IDLE_PAUSE_MS, IDLE_RESERVE_MS } from "@/lib/goal-progress";

// localStorage: the goal whose timer this browser started or resumed. Only that
// browser auto-pauses it, so closing a tab on another device never does.
const OWNED_KEY = "humanka:timer-goal";
// sessionStorage: survives a reload of the same tab but not closing it.
const PAUSED_KEY = "humanka:timer-auto-paused";
const CHANNEL = "humanka-timer";
const RELOAD_WINDOW_MS = 30_000;
// Lets the closing tab's pause beacon land before another tab resumes.
const HANDOFF_DELAY_MS = 1_000;
// Activity reaches the server at most this often; the idle limits are hours long.
const PING_EVERY_MS = 5 * 60_000;
const CHECK_EVERY_MS = 30_000;
const REMINDER_AT_MS = IDLE_PAUSE_MS - 30 * 60_000;

type Prompt = "idle" | "paused" | "verify";

export function claimTimer(goalId: string) {
  try { localStorage.setItem(OWNED_KEY, goalId); } catch {}
}

export function releaseTimer(goalId: string) {
  try { if (localStorage.getItem(OWNED_KEY) === goalId) localStorage.removeItem(OWNED_KEY); } catch {}
}

/** Asks once, from a click (browsers require one), so idle check-ins can reach a background tab. */
export function requestIdleNotifications() {
  if (typeof Notification !== "undefined" && Notification.permission === "default") {
    void Notification.requestPermission().catch(() => {});
  }
}

function body(operation: "pause" | "resume" | "activity", goalId: string) {
  return new URLSearchParams({ operation, goalId });
}

function ownedGoal() {
  try { return localStorage.getItem(OWNED_KEY); } catch { return null; }
}

/**
 * Closing a HumanKa tab pauses the goal timer this browser is running, so a
 * forgotten timer does not keep counting. Every closing tab sends the pause; a
 * reload of that tab, or another HumanKa tab that is still open, resumes it
 * right away, so only closing the last tab leaves it paused.
 *
 * It also watches for activity in HumanKa while the timer runs. After an hour
 * without any, it asks "Still focusing?" (in the tab and, when allowed, as a
 * browser notification); the server holds the time from then on as reserved,
 * and pauses the timer at three hours. Reserved time counts only once the user
 * verifies it on the Goals page. Renders only that check-in banner.
 */
export function TimerAutoPause() {
  const router = useRouter();
  const onGoalsPage = usePathname() === "/user/goals";
  const [prompt, setPrompt] = useState<Prompt | null>(null);

  useEffect(() => {
    const resume = (goalId: string) => {
      void fetch("/api/goals/timer", { method: "POST", body: body("resume", goalId) })
        .then((response) => { if (response.ok) router.refresh(); })
        .catch(() => {});
    };

    try {
      const saved = sessionStorage.getItem(PAUSED_KEY);
      sessionStorage.removeItem(PAUSED_KEY);
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (saved && navigation?.type === "reload") {
        const { goalId, at } = JSON.parse(saved) as { goalId: string; at: number };
        if (Date.now() - at < RELOAD_WINDOW_MS) resume(goalId);
      }
    } catch {}

    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
    const pending = new Set<number>();
    if (channel) {
      channel.onmessage = (event: MessageEvent<{ autoPaused?: string }>) => {
        const goalId = event.data?.autoPaused;
        if (!goalId) return;
        const timeout = window.setTimeout(() => { pending.delete(timeout); resume(goalId); }, HANDOFF_DELAY_MS);
        pending.add(timeout);
      };
    }

    const onPageHide = () => {
      // Closing the whole window hides every tab: none of them may resume.
      pending.forEach((timeout) => window.clearTimeout(timeout));
      pending.clear();
      let goalId: string | null = null;
      try { goalId = localStorage.getItem(OWNED_KEY); } catch {}
      if (!goalId) return;
      navigator.sendBeacon("/api/goals/timer", body("pause", goalId));
      try { sessionStorage.setItem(PAUSED_KEY, JSON.stringify({ goalId, at: Date.now() })); } catch {}
      channel?.postMessage({ autoPaused: goalId });
    };
    window.addEventListener("pagehide", onPageHide);

    let lastActivity = Date.now();
    let lastPing = 0;
    // 0 active, 1 reserving, 2 reminded, 3 paused: each check-in fires once per idle stretch.
    let stage = 0;
    const ping = (goalId: string) => {
      lastPing = Date.now();
      void fetch("/api/goals/timer", { method: "POST", body: body("activity", goalId) })
        .then((response) => response.ok ? response.json() as Promise<{ needsVerify: boolean }> : null)
        .then((result) => { if (result?.needsVerify) { setPrompt("verify"); router.refresh(); } })
        .catch(() => {});
    };
    const onActivity = () => {
      const now = Date.now();
      if (now - lastActivity < 1_000 && lastPing) return;
      const wasIdle = now - lastActivity >= IDLE_RESERVE_MS;
      lastActivity = now;
      if (stage) { stage = 0; setPrompt((current) => current === "verify" ? current : null); }
      const goalId = ownedGoal();
      // The first activity on each page load pings too, which catches a return after sleep.
      if (goalId && (wasIdle || now - lastPing >= PING_EVERY_MS)) ping(goalId);
    };
    const notify = (title: string, message: string) => {
      if (typeof Notification === "undefined" || Notification.permission !== "granted" || document.hasFocus()) return;
      try {
        const notification = new Notification(title, { body: message, tag: "humanka-idle" });
        notification.onclick = () => { window.focus(); notification.close(); onActivity(); };
      } catch {}
    };
    const check = () => {
      if (!ownedGoal()) return;
      const idle = Date.now() - lastActivity;
      if (idle >= IDLE_PAUSE_MS && stage < 3) {
        stage = 3;
        setPrompt("paused");
        router.refresh();
        notify("Your focus timer paused", "No activity in HumanKa for 3 hours. Verify your focus time when you're back.");
      } else if (idle >= REMINDER_AT_MS && stage < 2) {
        stage = 2;
        notify("Your focus timer pauses in 30 minutes", "Still focusing? Click to keep counting your time.");
      } else if (idle >= IDLE_RESERVE_MS && stage < 1) {
        stage = 1;
        setPrompt("idle");
        notify("Still focusing?", "No activity in HumanKa for an hour. Time from now on is reserved until you confirm.");
      }
    };
    const activityEvents = ["pointerdown", "pointermove", "keydown", "touchstart", "scroll"] as const;
    // Capture, so scrolling inside any container counts too.
    activityEvents.forEach((type) => document.addEventListener(type, onActivity, { capture: true, passive: true }));
    const interval = window.setInterval(check, CHECK_EVERY_MS);

    return () => {
      activityEvents.forEach((type) => document.removeEventListener(type, onActivity, { capture: true }));
      window.clearInterval(interval);
      window.removeEventListener("pagehide", onPageHide);
      pending.forEach((timeout) => window.clearTimeout(timeout));
      channel?.close();
    };
  }, [router]);

  // On the Goals page, the page itself shows the reserve and the verify dialog.
  if (!prompt || (onGoalsPage && prompt !== "idle")) return null;
  const message = prompt === "idle" ? "No activity for an hour. Time from now on is reserved until you confirm you're still focusing."
    : prompt === "paused" ? "Your focus timer paused after 3 hours without activity."
    : "You have reserved focus time to verify.";
  return <div role="status" className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-background p-4 text-sm shadow-lg">
    <p className="min-w-0 flex-1">{message}</p>
    {prompt === "idle" ? <Button size="sm" onClick={() => setPrompt(null)}>I&apos;m still focusing</Button>
      : <Button size="sm" asChild><Link href="/user/goals">Verify focus time</Link></Button>}
  </div>;
}
