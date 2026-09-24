export default function ScheduleLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-8" role="status" aria-label="Loading your schedules">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
        <p className="text-muted-foreground mt-2 text-sm">Plan your week, one day and time at a time.</p>
      </header>
      <div aria-hidden="true" className="space-y-6 motion-safe:animate-pulse">
        <div className="bg-muted h-12 w-64 rounded-lg" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {Array.from({ length: 7 }, (_, day) => (
            <div key={day} className="bg-muted min-h-44 rounded-xl border" />
          ))}
        </div>
        <div className="bg-muted h-32 rounded-xl" />
      </div>
    </div>
  );
}
