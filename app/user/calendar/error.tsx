"use client";

import { Button } from "@/components/ui/button";

export default function CalendarError({ unstable_retry }: { unstable_retry: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-5xl rounded-xl border p-6">
      <h1 className="text-xl font-semibold">Could not load your calendar</h1>
      <p className="text-muted-foreground mt-2 text-sm">Please try again to load your completed tasks.</p>
      <Button className="mt-4" onClick={() => unstable_retry()}>Try again</Button>
    </div>
  );
}
