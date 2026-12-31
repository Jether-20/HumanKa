import { Check, TrendingUp } from "lucide-react";

import { Reveal } from "@/components/marketing/reveal";
import { Eyebrow, Section, SectionHeading } from "@/components/marketing/section";

export function Insights() {
  return (
    <Section className="border-t">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <Reveal>
          <Eyebrow>Progress</Eyebrow>
          <SectionHeading>See the progress your daily work is creating.</SectionHeading>
          <p className="text-muted-foreground mt-6 text-lg leading-relaxed">Every completed task moves a goal forward. See what you’ve finished, celebrate momentum, and know where to focus next.</p>
        </Reveal>
        <Reveal delay={120} className="bg-card rounded-2xl border p-6">
          <div className="flex items-start justify-between gap-5">
            <div><p className="text-muted-foreground text-xs tracking-widest uppercase">Goal progress</p><h3 className="mt-2 text-xl font-semibold">Launch my portfolio</h3></div>
            <span className="bg-delta/10 text-delta flex items-center gap-1 rounded-full px-3 py-1 text-xs"><TrendingUp className="size-3" /> On track</span>
          </div>
          <div className="mt-8 flex items-end justify-between"><p className="text-5xl font-semibold tracking-tight">60%</p><p className="text-muted-foreground text-sm">3 of 5 tasks</p></div>
          <div className="bg-secondary mt-4 h-3 overflow-hidden rounded-full"><div className="bg-primary h-full w-3/5 rounded-full" /></div>
          <div className="mt-7 border-t pt-5">
            <p className="text-muted-foreground text-xs tracking-widest uppercase">Completed this week</p>
            <ul className="mt-4 space-y-3 text-sm">{["Choose featured projects", "Outline the homepage", "Write first case study"].map((task) => <li key={task} className="flex items-center gap-3"><span className="bg-primary text-primary-foreground grid size-5 place-items-center rounded-full"><Check className="size-3" /></span>{task}</li>)}</ul>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
