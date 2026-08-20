import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Shared shell for the landing page sections. Every section is the same
 * measure and the same vertical rhythm; only the content inside varies.
 */
export function Section({
  className,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section
      className={cn("mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28", className)}
      {...props}
    />
  );
}

/**
 * Mono, letterspaced, dot-led. Reads as a column header in a ledger, which is
 * the visual argument the whole page is making.
 */
export function Eyebrow({ className, children, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "text-muted-foreground flex items-center gap-2.5 font-mono text-xs tracking-[0.2em] uppercase",
        className
      )}
      {...props}
    >
      <span aria-hidden className="bg-delta size-1.5 rounded-full" />
      {children}
    </p>
  );
}

export function SectionHeading({
  className,
  ...props
}: React.ComponentProps<"h2">) {
  return (
    <h2
      className={cn(
        "mt-5 max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl",
        className
      )}
      {...props}
    />
  );
}

export function Lede({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "text-muted-foreground mt-6 max-w-2xl text-lg leading-relaxed",
        className
      )}
      {...props}
    />
  );
}
