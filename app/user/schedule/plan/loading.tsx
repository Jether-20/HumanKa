export default function PlanLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-8" role="status" aria-label="Loading your plan">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
        <p className="text-muted-foreground mt-2 text-sm">Empty your head, pick what matters, and give it a time.</p>
      </header>
      <div aria-hidden="true" className="grid gap-6 motion-safe:animate-pulse lg:grid-cols-2">
        <div className="bg-muted h-80 rounded-xl" />
        <div className="bg-muted h-80 rounded-xl" />
      </div>
    </div>
  );
}
