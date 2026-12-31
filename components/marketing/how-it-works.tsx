import { Check, Clock3 } from "lucide-react";

import { Reveal } from "@/components/marketing/reveal";
import { Eyebrow, Section, SectionHeading } from "@/components/marketing/section";

const TASKS = [
  { time: "9:00 AM", title: "Write portfolio case study", tag: "Portfolio" },
  { time: "1:30 PM", title: "Review homepage layout", tag: "Portfolio" },
  { time: "4:00 PM", title: "Book dentist appointment", tag: "Personal" },
];

export function HowItWorks() {
  return (
    <Section className="border-t">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <Reveal className="order-2 rounded-2xl border bg-card p-5 lg:order-1">
          <div className="flex items-center justify-between border-b pb-4">
            <div><p className="text-muted-foreground text-xs tracking-widest uppercase">Today</p><p className="mt-1 text-xl font-semibold">Thursday, September 10</p></div>
            <span className="bg-delta/10 text-delta rounded-full px-3 py-1 text-xs">3 planned</span>
          </div>
          <div className="mt-3 space-y-2">
            {TASKS.map((task, index) => (
              <div key={task.title} className="flex gap-3 rounded-xl border bg-background p-4">
                <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border ${index === 0 ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground"}`}>
                  {index === 0 ? <Check className="size-3" /> : null}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={index === 0 ? "text-muted-foreground line-through" : "font-medium"}>{task.title}</p>
                  <div className="text-muted-foreground mt-2 flex items-center gap-3 text-xs"><span className="flex items-center gap-1"><Clock3 className="size-3" />{task.time}</span><span>{task.tag}</span></div>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
        <Reveal delay={120} className="order-1 lg:order-2">
          <Eyebrow>Today</Eyebrow>
          <SectionHeading>See what needs your attention today.</SectionHeading>
          <p className="text-muted-foreground mt-6 text-lg leading-relaxed">Start each day with a focused list drawn from your plans—not another overwhelming backlog. Finish one thing, then move to the next.</p>
        </Reveal>
      </div>
    </Section>
  );
}
