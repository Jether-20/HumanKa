// @ts-check
// Serwist "configurator mode": `serwist build` runs after `next build` and
// bundles app/sw.ts into public/sw.js with esbuild. It does not hook into the
// bundler, so `next dev` and `next build` stay on Turbopack.
import { randomUUID } from "node:crypto";
import { serwist } from "@serwist/next/config";

export default serwist({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  // Pages are auth-gated and data-driven; never precache prerendered HTML so a
  // stale build-time copy can't stand in for live schedules or goals.
  precachePrerendered: false,
  // The offline fallback is the one page that must be available offline.
  additionalPrecacheEntries: [{ url: "/~offline", revision: randomUUID() }],
});
