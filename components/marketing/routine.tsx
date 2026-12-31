import { Repeat } from "lucide-react";

import { Reveal } from "@/components/marketing/reveal";
import { Eyebrow, Lede, Section, SectionHeading } from "@/components/marketing/section";

const BLOCKS = [
  { title: "Breakfast", time: "7:00 AM – 7:30 AM" },
  { title: "Lunch break", time: "12:00 PM – 1:00 PM" },
  { title: "Workout", time: "5:30 PM – 6:30 PM" },
  { title: "Sleep", time: "10:00 PM – 6:00 AM" },
];

export function Routine() {
  return (
    <Section id="daily-routine" className="border-t">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <Reveal className="bg-card order-2 rounded-2xl border p-5 lg:order-1">
          <p className="flex items-center gap-2 text-sm font-semibold"><Repeat className="text-delta size-4" aria-hidden />Daily routine</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Slot label="Now" block={BLOCKS[1]} highlight />
            <Slot label="Next" block={BLOCKS[2]} />
          </div>
          <ul className="bg-background mt-3 divide-y rounded-xl border">
            {BLOCKS.map((block) => (
              <li key={block.title} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-3 text-sm">
                <span className="font-medium">{block.title}</span>
                <span className="text-muted-foreground font-mono text-xs">{block.time}</span>
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={120} className="order-1 lg:order-2">
          <Eyebrow>Daily Routine</Eyebrow>
          <SectionHeading>Plan around the life you already have.</SectionHeading>
          <Lede>Add your meals, work, workouts, and sleep once, and they repeat every week. Today’s Plan works around those hours, and your board shows what’s on now and what’s next.</Lede>
        </Reveal>
      </div>
    </Section>
  );
}

function Slot({ label, block, highlight = false }: { label: string; block: { title: string; time: string }; highlight?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${highlight ? "border-primary/40 bg-primary/5" : "bg-background"}`}>
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
      <p className="mt-1 font-semibold">{block.title}</p>
      <p className="text-muted-foreground font-mono text-xs">{block.time}</p>
    </div>
  );
}
