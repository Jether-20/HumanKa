"use client";

import { useEffect, useState } from "react";

/** The server's time in milliseconds, ticking every second only while `running`. */
export function useServerClock(serverNow: number, running: boolean) {
  const [clock, setClock] = useState({ serverNow, elapsed: 0 });
  useEffect(() => {
    if (!running) return;
    const start = Date.now();
    const interval = window.setInterval(() => setClock({ serverNow, elapsed: Date.now() - start }), 1000);
    return () => window.clearInterval(interval);
  }, [running, serverNow]);
  return clock.serverNow === serverNow ? serverNow + clock.elapsed : serverNow;
}
