import { Eyebrow, Section, SectionHeading } from "@/components/marketing/section";

const RATINGS = [
  { name: "Energy", score: 3 },
  { name: "Pressure", score: 4 },
];

export function Calibration() {
  return (
    <Section id="calibration" className="border-t">
      <Eyebrow>Optional</Eyebrow>

      <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHeading className="mt-5">
            Two seconds a day makes the rest of it honest.
          </SectionHeading>
          <p className="text-muted-foreground mt-6 text-lg leading-relaxed">
            Rate your energy and your pressure at the end of the day. HumanKa
            correlates those ratings against the numbers it computed and tells
            you which of its signals actually track your experience — and which
            ones do not. Skip it and the dashboard still works; it just stays
            uncalibrated.
          </p>
        </div>

        <div className="bg-card self-center rounded-xl border">
          <div className="flex items-center justify-between border-b px-4 py-3 font-mono text-xs">
            <span className="tracking-widest uppercase">end_of_day</span>
            <span className="text-muted-foreground">Aug 26</span>
          </div>

          <div className="space-y-4 px-4 py-5">
            {RATINGS.map((rating) => (
              <div key={rating.name} className="flex items-center gap-4">
                <span className="text-muted-foreground w-20 font-mono text-xs">
                  {rating.name}
                </span>
                <span aria-hidden className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((step) => (
                    <span
                      key={step}
                      className={
                        step <= rating.score
                          ? "bg-delta size-2.5 rounded-full"
                          : "bg-muted-foreground/25 size-2.5 rounded-full"
                      }
                    />
                  ))}
                </span>
                <span className="text-foreground ml-auto font-mono text-xs tabular-nums">
                  {rating.score}/5
                </span>
              </div>
            ))}
          </div>

          <div className="bg-secondary space-y-1 border-t px-4 py-3 font-mono text-xs">
            <p className="text-muted-foreground">
              <span className="text-foreground">tracks energy</span> · concurrent
              load · time to first touch
            </p>
            <p className="text-muted-foreground">
              <span className="text-foreground">no correlation</span> ·
              late-night activity
            </p>
          </div>
        </div>
      </div>
    </Section>
  );
}
