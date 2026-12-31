"use client";

import Lenis from "lenis";
import { useEffect } from "react";

/**
 * Renders nothing. Gives mouse-wheel scrolling inertia while the landing page
 * is mounted; the app itself keeps native scrolling. Touch scrolling stays
 * native (phones already have inertia), and Lenis turns itself off for visitors
 * who prefer reduced motion. In-page links must be plain
 * `<a href="#id">`: next/link would jump to the target before Lenis can glide.
 */
export function SmoothScroll() {
  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true,
      // Lower glides longer; the library default is 0.1.
      lerp: 0.08,
      // Also glide to in-page links.
      anchors: true,
    });
    return () => lenis.destroy();
  }, []);

  return null;
}
