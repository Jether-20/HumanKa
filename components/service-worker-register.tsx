"use client";

import { useEffect } from "react";

/**
 * Renders nothing. Registers the Serwist worker (public/sw.js, emitted by
 * `serwist build`) in production only. In development no worker is built, so
 * any worker left over from testing a production build on localhost is
 * removed instead, keeping dev free of cached responses.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(registrations.map((r) => r.unregister())),
        );
      return;
    }

    void navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // Registration failing just means no offline support; the app works.
      });
  }, []);

  return null;
}
