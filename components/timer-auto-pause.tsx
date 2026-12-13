"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// localStorage: the goal whose timer this browser started or resumed. Only that
// browser auto-pauses it, so closing a tab on another device never does.
const OWNED_KEY = "humanka:timer-goal";
// sessionStorage: survives a reload of the same tab but not closing it.
const PAUSED_KEY = "humanka:timer-auto-paused";
const CHANNEL = "humanka-timer";
const RELOAD_WINDOW_MS = 30_000;
// Lets the closing tab's pause beacon land before another tab resumes.
const HANDOFF_DELAY_MS = 1_000;

export function claimTimer(goalId: string) {
  try { localStorage.setItem(OWNED_KEY, goalId); } catch {}
}

export function releaseTimer(goalId: string) {
  try { if (localStorage.getItem(OWNED_KEY) === goalId) localStorage.removeItem(OWNED_KEY); } catch {}
}

function body(operation: "pause" | "resume", goalId: string) {
  return new URLSearchParams({ operation, goalId });
}

/**
 * Renders nothing. Closing a HumanKa tab pauses the goal timer this browser is
 * running, so a forgotten timer does not keep counting. Every closing tab
 * sends the pause; a reload of that tab, or another HumanKa tab that is still
 * open, resumes it right away, so only closing the last tab leaves it paused.
 */
export function TimerAutoPause() {
  const router = useRouter();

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

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      pending.forEach((timeout) => window.clearTimeout(timeout));
      channel?.close();
    };
  }, [router]);

  return null;
}
