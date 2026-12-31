import { ArrowDown, Check, Clock, Pause } from "lucide-react";

import { Reveal } from "@/components/marketing/reveal";
import { Eyebrow, Lede, Section, SectionHeading } from "@/components/marketing/section";

const STEPS = [
  { title: "Empty your head.", detail: "Type everything down, one task per line." },
  { title: "Pick what matters.", detail: "Two quick questions put the right tasks on top." },
  { title: "Give it a time.", detail: "Each task gets a box in the free time you have left today." },
  { title: "Start the timer.", detail: "Focus on one box, then see planned and actual time side by side." },
];

const BRAIN_DUMP = ["Write case study", "Pay the electric bill", "Reply to Ana"];

export function TimeBoxing() {
  return (
    <Section id="todays-plan" className="border-t">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <Reveal>
          <Eyebrow>Today’s Plan</Eyebrow>
          <SectionHeading>Turn a messy head into a day that fits.</SectionHeading>
          <Lede>Write it all down, then let HumanKa help you choose a few tasks and give each one a real time.</Lede>
          <ol className="mt-8 space-y-5">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span aria-hidden className="bg-primary text-primary-foreground grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold">{index + 1}</span>
                <div><p className="font-medium">{step.title}</p><p className="text-muted-foreground mt-0.5 text-sm">{step.detail}</p></div>
              </li>
            ))}
          </ol>
        </Reveal>

        <div>
          <Reveal className="bg-card rounded-2xl border p-5">
            <p className="text-muted-foreground text-xs tracking-widest uppercase">Brain dump</p>
            <ul className="mt-3 flex flex-wrap gap-2 text-sm">
              {BRAIN_DUMP.map((task) => <li key={task} className="bg-background rounded-lg border px-3 py-1.5">{task}</li>)}
            </ul>
          </Reveal>
          <Reveal delay={120}><ArrowDown className="text-delta mx-auto my-3 size-5" aria-hidden /></Reveal>
          <Reveal delay={240} className="bg-card rounded-2xl border p-5">
            <p className="text-muted-foreground text-xs tracking-widest uppercase">Today’s boxes</p>
            <div className="mt-3 space-y-3">
              <div className="bg-background rounded-xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <BoxTime>8:30 AM – 9:00 AM</BoxTime>
                  <span className="text-muted-foreground flex items-center gap-1 text-xs"><Check className="size-3" aria-hidden />Completed</span>
                </div>
                <p className="mt-2 font-semibold">Pay the electric bill</p>
                <p className="mt-1 text-sm">Planned 30m · Actual 25m <span className="text-muted-foreground">(5m under)</span></p>
              </div>
              <div className="border-primary/40 bg-primary/5 rounded-xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <BoxTime>9:30 AM – 10:30 AM</BoxTime>
                  <span className="bg-delta/10 text-delta rounded-full px-3 py-1 text-xs">Focusing</span>
                </div>
                <p className="mt-2 font-semibold">Write case study</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <p className="flex flex-wrap items-baseline gap-2">
                    <span className="font-mono text-2xl tabular-nums">00:24:10</span>
                    <span className="text-muted-foreground text-xs">of 1h planned</span>
                  </p>
                  {/* Part of the picture, not a control. */}
                  <span aria-hidden className="bg-background flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium"><Pause className="size-3" />Pause</span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}

function BoxTime({ children }: { children: string }) {
  return <span className="text-brand flex items-center gap-2 text-sm font-medium"><Clock className="size-4" aria-hidden />{children}</span>;
}
