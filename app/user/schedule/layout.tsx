import { Suspense } from "react";

import AppShell from "@/components/app-shell";
import ScheduleLoading from "./loading";

export default function ScheduleLayout({ children }: { children: React.ReactNode }) {
  // loading.tsx wraps the page, but cannot cover the shell's session lookup.
  return (
    <Suspense fallback={<main className="flex-1 px-4 py-8 sm:px-6"><ScheduleLoading /></main>}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
