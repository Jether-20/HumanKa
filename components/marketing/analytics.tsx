import { InsightCard } from "@/components/insights/insight-card";
import { Reveal } from "@/components/marketing/reveal";
import { Eyebrow, Lede, Section, SectionHeading } from "@/components/marketing/section";
import type { Insight } from "@/lib/insights";

// Sample data in the real card, worded like lib/time-box-insights.ts.
const SAMPLES: Extract<Insight, { ready: true }>[] = [
  {
    key: "box-consistency",
    label: "Consistency",
    ready: true,
    value: "9 / 12",
    sentence: "You finished every planned box on 9 of the 12 days you made a plan.",
    viz: { kind: "meter", percent: 75 },
  },
  {
    key: "box-overruns",
    label: "Overruns",
    ready: true,
    value: "8 / 20",
    sentence: "8 of your 20 timed boxes went past the time you planned, typically by 15m.",
    viz: { kind: "meter", percent: 40 },
  },
  {
    key: "box-accuracy",
    label: "Planning accuracy",
    ready: true,
    value: "1.2×",
    sentence: "Your last 20 timed boxes typically took 1.2× the time you guessed. Today’s Plan suggests longer boxes to match.",
  },
];

export function Analytics() {
  return (
    <Section id="analytics" className="border-t">
      <Reveal>
        <Eyebrow className="justify-center">Analytics</Eyebrow>
        <SectionHeading className="mx-auto text-center">Learn how long things really take you.</SectionHeading>
        <Lede className="mx-auto text-center">After a few finished boxes, HumanKa shows how your plans actually went, so tomorrow’s plan is more honest than today’s.</Lede>
      </Reveal>
      <div className="mt-14 grid gap-6 md:grid-cols-3">
        {SAMPLES.map((insight, index) => (
          <Reveal key={insight.key} delay={index * 120} className="grid">
            <InsightCard insight={insight} />
          </Reveal>
        ))}
      </div>
      <p className="text-muted-foreground mt-6 text-center text-xs">Sample numbers. Yours come only from what you do in HumanKa.</p>
    </Section>
  );
}
