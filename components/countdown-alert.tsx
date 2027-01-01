"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { releaseTimer } from "@/components/timer-auto-pause";
import { Button } from "@/components/ui/button";

// localStorage: when the running board countdown reaches zero, on this browser's clock.
const COUNTDOWN_KEY = "humanka:countdown";

type Countdown = { at: number; title: string; target: string };

export function setCountdown({ left, title, target }: { left: number; title: string; target: string }) {
  const countdown: Countdown = { at: Date.now() + left, title, target };
  try { localStorage.setItem(COUNTDOWN_KEY, JSON.stringify(countdown)); } catch {}
}

export function clearCountdown() {
  try { localStorage.removeItem(COUNTDOWN_KEY); } catch {}
}

function dueCountdown(): Countdown | null {
  try {
    const countdown = JSON.parse(localStorage.getItem(COUNTDOWN_KEY) ?? "null") as Countdown | null;
    return countdown && Date.now() >= countdown.at ? countdown : null;
  } catch {
    return null;
  }
}

async function notify(title: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted" || document.hasFocus()) return;
  const options = { body: `“${title}” reached its countdown. The timer is now counting overtime.`, tag: "humanka-countdown" };
  try {
    // Android only allows notifications through the service worker, which dev does not have.
    const worker = await navigator.serviceWorker?.getRegistration();
    if (worker) await worker.showNotification("Time's up", options);
    else new Notification("Time's up", options).onclick = () => window.focus();
  } catch {}
}

/**
 * Says "Time's up" when the board's countdown ends, on whichever HumanKa page
 * is open. The timer itself keeps running as overtime.
 */
export function CountdownAlert() {
  const pathname = usePathname();
  const [title, setTitle] = useState<string | null>(null);

  useEffect(() => {
    const check = async () => {
      const due = dueCountdown();
      if (!due) return;
      // Removed first, so only one open tab announces it.
      clearCountdown();
      // The timer may have ended elsewhere, such as on the plan or another
      // device. Without an answer, announce it anyway.
      const result = await fetch("/api/goals/timer", { method: "POST", body: new URLSearchParams({ operation: "status", target: due.target }) })
        .then((response) => response.ok ? response.json() as Promise<{ open: boolean }> : null)
        .catch(() => null);
      if (result && !result.open) { releaseTimer(due.target); return; }
      setTitle(due.title);
      void notify(due.title);
    };
    const interval = window.setInterval(() => void check(), 1000);
    // Closing the page pauses the timer, so its end time no longer holds. The
    // board sets a new one when it continues.
    window.addEventListener("pagehide", clearCountdown);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pagehide", clearCountdown);
    };
  }, []);

  // The board's own timer card already shows it, so seeing the board settles it.
  if (title && pathname === "/dashboard") setTitle(null);
  if (!title || pathname === "/dashboard") return null;
  return (
    <div role="alert" className="bg-background fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 p-4 text-sm shadow-lg">
      <p className="min-w-0 flex-1 break-words">Time&apos;s up on “{title}”. The timer is now counting overtime.</p>
      <Button size="sm" variant="ghost" onClick={() => setTitle(null)}>Dismiss</Button>
      <Button size="sm" asChild><Link href="/dashboard" onClick={() => setTitle(null)}>Open Board</Link></Button>
    </div>
  );
}
