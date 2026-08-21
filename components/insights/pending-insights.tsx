import type { Insight } from "@/lib/insights";

/**
 * What is not computable yet, and exactly what each one is still short of.
 * Deliberately plain — no cards, no accent — because this is the app admitting
 * a limit, which is the one thing on the page that should not look like a
 * feature.
 */
export function PendingInsights({
  insights,
}: {
  insights: Extract<Insight, { ready: false }>[];
}) {
  if (insights.length === 0) return null;

  return (
    <section aria-labelledby="pending-heading" className="mt-16">
      <h2
        id="pending-heading"
        className="text-muted-foreground font-mono text-xs tracking-[0.2em] uppercase"
      >
        Not yet
      </h2>

      <dl className="mt-6 max-w-4xl">
        {insights.map((insight) => (
          <div
            key={insight.key}
            className="grid gap-1 border-t py-4 md:grid-cols-[16rem_1fr] md:gap-10"
          >
            <dt className="font-medium">{insight.label}</dt>
            <dd className="text-muted-foreground text-sm leading-relaxed">
              {insight.needs}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
