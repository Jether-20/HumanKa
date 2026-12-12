"use client";

import {
  Bell,
  CalendarDays,
  ChartColumn,
  Lock,
  SquareKanban,
  Target,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Board", icon: SquareKanban },
  { href: "/user/schedule", label: "Schedule", icon: CalendarDays },
  { href: "/user/goals", label: "Goals", icon: Target },
  { href: "/insights", label: "Analytics", icon: ChartColumn },
  { href: "/user/confidential", label: "Confidential", icon: Lock },
  { href: "/notifications", label: "Notifications", icon: Bell },
] as const;

export function MainNav({
  vertical = false,
  onNavigate,
}: {
  vertical?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className={cn("flex gap-1", vertical ? "flex-col" : "items-center")}
    >
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;

        // The vertical (mobile sidebar) layout adds an icon per row and marks
        // the active page with the brand tint; the header row stays text-only.
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "shrink-0 rounded-md text-sm font-medium transition-colors",
              vertical ? "flex items-center gap-3 px-3 py-2.5" : "px-3 py-2",
              active
                ? vertical
                  ? "bg-brand/10 text-brand font-semibold"
                  : "bg-secondary text-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            {vertical ? <Icon className="size-4" aria-hidden="true" /> : null}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
