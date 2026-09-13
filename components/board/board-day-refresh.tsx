"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { boardDayStart, nextBoardDayStart } from "@/lib/board-day";

/** Refresh stale server-rendered cards at midnight, including after tab sleep. */
export function BoardDayRefresh({ renderedDay }: { renderedDay: number }) {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    function checkDay() {
      clearTimeout(timer);
      const now = new Date();
      const stale = boardDayStart(now).getTime() !== renderedDay;
      if (stale) router.refresh();
      // Retry stale views after a failed request; a successful refresh replaces
      // renderedDay and resets this effect to the next midnight.
      timer = setTimeout(
        checkDay,
        stale ? 60_000 : nextBoardDayStart(now).getTime() - now.getTime()
      );
    }

    function onVisible() {
      if (document.visibilityState === "visible") checkDay();
    }

    checkDay();
    window.addEventListener("focus", checkDay);
    window.addEventListener("online", checkDay);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", checkDay);
      window.removeEventListener("online", checkDay);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [renderedDay, router]);

  return null;
}
