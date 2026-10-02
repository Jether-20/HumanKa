import { InsightBar } from "@/components/insight-bar";
import type { Insight } from "@/lib/insights";

/**
 * Same anatomy as the landing page samples: a mono label, the figure pulled out
 * to be scannable, the mark, then the sentence that says what it means. Values
 * take proportional figures — tabular-nums makes a number this large read
 * loose, and nothing here is in a column that needs to align.
 */
export function InsightCard({
  insight,
}: {
  insight: Extract<Insight, { ready: true }>;
}) {
  return (
    <article className="bg-card flex flex-col rounded-xl border p-6">
      <p className="text-muted-foreground font-mono text-xs tracking-widest uppercase">
        {insight.label}
      </p>

      <p className="mt-3 text-4xl font-semibold tracking-tight">
        {insight.value}
      </p>

      {insight.viz?.kind === "meter" ? (
        <div className="mt-5">
          <InsightBar percent={insight.viz.percent} />
        </div>
      ) : null}

      {insight.viz?.kind === "compare" ? (
        <div className="mt-5 space-y-3">
          {insight.viz.rows.map((row) => (
            <div key={row.name} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 font-mono text-xs">
                <span className="text-muted-foreground">{row.name}</span>
                <span className="text-foreground tabular-nums">
                  {row.value}
                </span>
              </div>
              <InsightBar percent={row.percent} muted={row.muted} />
            </div>
          ))}
        </div>
      ) : null}

      <p className="text-muted-foreground mt-5 text-sm leading-relaxed">
        {insight.sentence}
      </p>
    </article>
  );
}
