import { Eyebrow, Lede, Section, SectionHeading } from "@/components/marketing/section";

/**
 * The same four writes under both data models. Left keeps one field and loses
 * the other three; right keeps all four and the gaps between them. The dates
 * are shared so the only difference on screen is what survived.
 */
const WRITES = [
  { at: "Aug 06 09:14", value: "To Do" },
  { at: "Aug 17 23:08", value: "In Progress" },
  { at: "Aug 21 10:02", value: "To Do" },
  { at: "Aug 26 01:19", value: "In Progress" },
];

export function Problem() {
  return (
    <Section id="problem" className="border-t">
      <Eyebrow>The problem</Eyebrow>
      <SectionHeading>Every task app deletes the interesting part.</SectionHeading>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 lg:gap-12">
        <Lede className="mt-0 max-w-none">
          When you drag a card from To Do to In Progress, most trackers
          overwrite one field and move on. The eleven days that card sat
          untouched are gone. So is the fact that you pushed its due date twice,
          started it at 11 PM, and had six other cards open at the same time.
        </Lede>
        <Lede className="mt-0 max-w-none">
          That discarded data is the only record of how you actually work.
          HumanKa writes it down instead.
        </Lede>
      </div>

      <div className="mt-14 grid gap-6 md:grid-cols-2">
        <figure className="bg-card flex flex-col rounded-xl border">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="font-mono text-xs tracking-widest uppercase">
              tasks.status
            </span>
            <span className="text-muted-foreground font-mono text-xs">
              overwritten
            </span>
          </div>
          <div className="flex-1 space-y-2 px-4 py-4 font-mono text-sm">
            {WRITES.map((write, index) => {
              const isCurrent = index === WRITES.length - 1;
              return (
                <p
                  key={write.at}
                  className={
                    isCurrent
                      ? "text-foreground"
                      : "text-muted-foreground/40 line-through"
                  }
                >
                  {write.value}
                </p>
              );
            })}
          </div>
          <figcaption className="text-muted-foreground border-t px-4 py-3 text-sm">
            One field, one value. Three of those writes left no trace, and
            neither did the time between them.
          </figcaption>
        </figure>

        <figure className="bg-card flex flex-col rounded-xl border">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="font-mono text-xs tracking-widest uppercase">
              event_log
            </span>
            <span className="text-delta font-mono text-xs">kept</span>
          </div>
          <div className="flex-1 space-y-2 px-4 py-4 font-mono text-sm">
            {WRITES.map((write) => (
              <p key={write.at} className="flex flex-wrap gap-x-4">
                <span className="text-muted-foreground tabular-nums">
                  {write.at}
                </span>
                <span className="text-foreground">{write.value}</span>
              </p>
            ))}
          </div>
          <figcaption className="text-muted-foreground border-t px-4 py-3 text-sm">
            Four writes, four rows. The shape of the work is in the gaps, and
            the gaps are still here.
          </figcaption>
        </figure>
      </div>
    </Section>
  );
}
