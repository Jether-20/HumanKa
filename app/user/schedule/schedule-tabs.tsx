"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const TABS = [
  { href: "/user/schedule", label: "Week" },
  { href: "/user/schedule/plan", label: "Today's Plan" },
  { href: "/user/schedule/routine", label: "Daily Routine" },
] as const;

/** Switches between dated schedules and the repeating daily routine. */
export function ScheduleTabs() {
  const pathname = usePathname();

  return (
    <nav aria-label="Schedule views" className="bg-muted inline-flex gap-1 rounded-lg p-1">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
