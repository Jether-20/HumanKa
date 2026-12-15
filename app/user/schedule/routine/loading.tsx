export default function RoutineLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-8" role="status" aria-label="Loading your routine">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
        <p className="text-muted-foreground mt-2 text-sm">Your daily living routine. It repeats every week.</p>
      </header>
      <div aria-hidden="true" className="space-y-6 motion-safe:animate-pulse">
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {Array.from({ length: 7 }, (_, day) => (
            <div key={day} className="bg-muted h-16 rounded-xl border" />
          ))}
        </div>
        <div className="bg-muted h-48 rounded-xl" />
      </div>
    </div>
  );
}
