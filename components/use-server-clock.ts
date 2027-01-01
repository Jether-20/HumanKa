"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The server's time in milliseconds. `now` ticks every second, only while
 * `running`; `read` gives the exact time in an event handler, running or not.
 */
export function useServerClock(serverNow: number, running: boolean) {
  const [clock, setClock] = useState({ serverNow, elapsed: 0 });
  // When this browser received serverNow, so a timer started long after the page
  // loaded still reads the right time.
  const received = useRef(0);
  useEffect(() => { received.current = Date.now(); }, [serverNow]);
  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setClock({ serverNow, elapsed: Date.now() - received.current }), 1000);
    return () => window.clearInterval(interval);
  }, [running, serverNow]);
  return {
    now: clock.serverNow === serverNow ? serverNow + clock.elapsed : serverNow,
    read: () => serverNow + Date.now() - received.current,
  };
}
