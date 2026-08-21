"use client";

import { useEffect } from "react";

import { setTimeZone } from "@/lib/actions/user";

/**
 * Renders nothing. Mounted only when the account has no zone recorded yet, it
 * reports the browser's own and never runs again.
 */
export function TimeZoneSync() {
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone) void setTimeZone(zone);
  }, []);

  return null;
}
