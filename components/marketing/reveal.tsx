"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Fades its content up the first time it scrolls into view. Pass a `delay` in
 * milliseconds to stagger siblings. The hidden state lives in globals.css
 * (`.reveal`), where it is skipped for reduced motion and without JavaScript.
 */
export function Reveal({
  delay = 0,
  className,
  style,
  ...props
}: React.ComponentProps<"div"> & { delay?: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [shown, setShown] = React.useState(false);

  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setShown(true);
        observer.disconnect();
      },
      // Start slightly inside the viewport so the movement is actually seen.
      { rootMargin: "0px 0px -10% 0px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-shown={shown || undefined}
      className={cn("reveal", className)}
      style={{ transitionDelay: `${delay}ms`, ...style }}
      {...props}
    />
  );
}
