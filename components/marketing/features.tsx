import { ArrowDown, CalendarDays, CheckSquare2, Target } from "lucide-react";

import { Reveal } from "@/components/marketing/reveal";
import { Eyebrow, Section, SectionHeading } from "@/components/marketing/section";

const STEPS = [
  { icon: Target, label: "Goals", detail: "Define what you want to achieve." },
  { icon: CheckSquare2, label: "Tasks", detail: "Break it into concrete next steps." },
  { icon: CalendarDays, label: "Plan", detail: "Decide when each step gets done." },
];

export function Features() {
  return (
    <Section id="how-it-works" className="border-t">
      <Reveal className="text-center"><Eyebrow className="justify-center">One connected system</Eyebrow><SectionHeading className="mx-auto">From a big idea to today’s plan.</SectionHeading></Reveal>
      <div className="mx-auto mt-14 max-w-2xl">
        {STEPS.map(({ icon: Icon, label, detail }, index) => (
          <Reveal key={label} delay={index * 120}>
            <div className="bg-card grid gap-4 rounded-xl border p-6 sm:grid-cols-[auto_1fr] sm:items-center">
              <span className="bg-primary text-primary-foreground grid size-12 place-items-center rounded-xl"><Icon className="size-6" /></span>
              <div><h3 className="text-xl font-semibold">{label}</h3><p className="text-muted-foreground mt-1">{detail}</p></div>
            </div>
            {index < STEPS.length - 1 ? <ArrowDown className="text-delta mx-auto my-3 size-5" aria-hidden /> : null}
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
