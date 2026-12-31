import { CalendarDays, ListChecks, Target } from "lucide-react";

import { Reveal } from "@/components/marketing/reveal";
import { Eyebrow, Lede, Section, SectionHeading } from "@/components/marketing/section";

const SCATTERED = [
  { icon: Target, label: "Goals", detail: "Buried in notes" },
  { icon: ListChecks, label: "Tasks", detail: "Spread across lists" },
  { icon: CalendarDays, label: "Plans", detail: "Disconnected from both" },
];

export function Problem() {
  return (
    <Section id="problem" className="border-t">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <Reveal>
          <Eyebrow>The problem</Eyebrow>
          <SectionHeading>You know what you want. The hard part is knowing what to do next.</SectionHeading>
          <Lede>Goals live in one place, tasks in another, and your daily plan somewhere else. HumanKa connects them so your ambitions turn into a clear next action.</Lede>
        </Reveal>
        <div className="space-y-3">
          {SCATTERED.map(({ icon: Icon, label, detail }, index) => (
            <Reveal key={label} delay={index * 120} className="bg-card flex items-center gap-4 rounded-xl border p-5" style={{ marginLeft: `${index * 1.5}rem` }}>
              <span className="bg-secondary grid size-10 shrink-0 place-items-center rounded-lg"><Icon className="text-delta size-5" /></span>
              <div><p className="font-medium">{label}</p><p className="text-muted-foreground text-sm">{detail}</p></div>
            </Reveal>
          ))}
        </div>
      </div>
    </Section>
  );
}
