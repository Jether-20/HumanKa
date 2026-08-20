import { Eyebrow, Section, SectionHeading } from "@/components/marketing/section";

/**
 * Sample dashboard tiles. Two mark vocabularies only, both single-hue: a meter
 * for "share of a whole", and two shades of the same hue for "this against your
 * baseline". No categorical palette, because nothing here encodes identity.
 *
 * Every figure is direct-labelled, so there is nothing a hover would reveal that
 * is not already on screen — which is why these carry no tooltip layer. The bars
 * are `aria-hidden`; the sentence under each tile is the accessible version.
 */
type Tile = {
  label: string;
  value: string;
  sentence: string;
  meter?: { percent: number };
  compare?: { name: string; value: string; percent: number; muted?: boolean }[];
};

const TILES: Tile[] = [
  {
    label: "Deadline proximity",
    value: "68%",
    sentence:
      "You started 68% of last month\u2019s tasks in the final 20% of their available time.",
    meter: { percent: 68 },
  },
  {
    label: "Time to first touch",
    value: "4 days",
    sentence:
      "Your median task sits in To Do for 4 days before you first touch it.",
  },
  {
    label: "Concurrent load",
    value: "9",
    sentence:
      "You had 9 tasks in progress on Tuesday. Your 90-day median is 3.",
    compare: [
      { name: "Tuesday", value: "9", percent: 100 },
      { name: "90-day median", value: "3", percent: 33, muted: true },
    ],
  },
  {
    label: "Deadline drift",
    value: "12",
    sentence:
      "You moved 12 deadlines later this month, up from 4 last month.",
    compare: [
      { name: "This month", value: "12", percent: 100 },
      { name: "Last month", value: "4", percent: 33, muted: true },
    ],
  },
  {
    label: "Late-night activity",
    value: "14 / 30",
    sentence:
      "You logged activity after 10 PM on 14 of the last 30 days, and had no zero-activity days.",
    meter: { percent: 47 },
  },
  {
    label: "Estimate accuracy",
    value: "+1h 20",
    sentence:
      "Tasks you estimate at 2 hours take 3 hours 20 on average. That gap has widened since June.",
    compare: [
      { name: "Estimated", value: "2h 00", percent: 60, muted: true },
      { name: "Actual", value: "3h 20", percent: 100 },
    ],
  },
];

/**
 * Thin mark, square at the baseline and 4px rounded at the data end. The track
 * is a dimmer step of the same hue, so state reads across the whole bar.
 */
function Bar({ percent, muted }: { percent: number; muted?: boolean }) {
  return (
    <div
      aria-hidden
      className="bg-chart-1/15 h-2 w-full overflow-hidden rounded-r-[4px]"
    >
      <div
        className={`h-full rounded-r-[4px] ${muted ? "bg-chart-1/45" : "bg-chart-1"}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

export function Insights() {
  return (
    <Section id="surfaces" className="border-t">
      <Eyebrow>What it surfaces</Eyebrow>
      <SectionHeading>Six weeks in, the dashboard reads like this.</SectionHeading>

      <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {TILES.map((tile) => (
          <article
            key={tile.label}
            className="bg-card flex flex-col rounded-xl border p-6"
          >
            <p className="text-muted-foreground font-mono text-xs tracking-widest uppercase">
              {tile.label}
            </p>

            {/* Proportional figures on purpose: tabular-nums makes a value this
                large read loose. Alignment only matters in columns. */}
            <p className="mt-3 text-4xl font-semibold tracking-tight">
              {tile.value}
            </p>

            {tile.meter ? (
              <div className="mt-5">
                <Bar percent={tile.meter.percent} />
              </div>
            ) : null}

            {tile.compare ? (
              <div className="mt-5 space-y-3">
                {tile.compare.map((row) => (
                  <div key={row.name} className="space-y-1.5">
                    <div className="flex items-baseline justify-between font-mono text-xs">
                      <span className="text-muted-foreground">{row.name}</span>
                      <span className="text-foreground tabular-nums">
                        {row.value}
                      </span>
                    </div>
                    <Bar percent={row.percent} muted={row.muted} />
                  </div>
                ))}
              </div>
            ) : null}

            <p className="text-muted-foreground mt-5 text-sm leading-relaxed">
              {tile.sentence}
            </p>
          </article>
        ))}
      </div>

      <p className="text-muted-foreground mt-10 max-w-3xl text-sm leading-relaxed">
        Every one of these is derived from timestamps on your own board. Nothing
        is inferred from anything you did not do inside the app.
      </p>
    </Section>
  );
}
