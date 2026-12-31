import Link from "next/link";
import { CalendarDays, Check, Circle, Target } from "lucide-react";

import { Eyebrow } from "@/components/marketing/section";
import { Button } from "@/components/ui/button";

const DAYS = ["MON", "TUE", "WED", "THU", "FRI"];

export function Hero() {
  return (
    <section className="mx-auto max-w-6xl px-4 pt-20 pb-24 sm:px-6 sm:pt-28 sm:pb-32">
      <div className="mx-auto max-w-4xl text-center">
        <Eyebrow className="motion-safe:animate-log-in justify-center">Goals · Tasks · Planning</Eyebrow>
        <h1 className="motion-safe:animate-log-in mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-6xl lg:text-7xl [animation-delay:100ms]">
          <span className="block">Less planning.</span>
          <span className="block">More <span className="text-primary">“human ka.”</span></span>
        </h1>
        <p className="text-muted-foreground motion-safe:animate-log-in mx-auto mt-7 max-w-2xl text-lg leading-relaxed [animation-delay:200ms] sm:text-xl">
          You’re not lazy, you’re just overwhelmed. HumanKa breaks your goals
          into small, clear steps, so starting feels easy and finishing feels
          natural.
        </p>
        <div className="motion-safe:animate-log-in mt-9 flex flex-wrap justify-center gap-3 [animation-delay:300ms]">
          <Button asChild size="lg"><Link href="/sign-up">Start planning</Link></Button>
          <Button asChild size="lg" variant="outline"><a href="#how-it-works">See how it works</a></Button>
        </div>
      </div>

      <div className="bg-card motion-safe:animate-log-in relative mx-auto mt-16 max-w-5xl overflow-hidden rounded-2xl border p-3 shadow-2xl shadow-black/20 [animation-delay:450ms] sm:p-5">
        <div className="grid gap-3 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="space-y-3">
            <div className="rounded-xl border bg-background p-5">
              <div className="flex items-center gap-2 text-sm font-medium"><Target className="text-delta size-4" /> Goal</div>
              <p className="mt-3 text-lg font-semibold">Launch my portfolio</p>
              <div className="bg-secondary mt-5 h-2 overflow-hidden rounded-full"><div className="bg-primary h-full w-3/5 rounded-full" /></div>
              <p className="text-muted-foreground mt-2 text-xs">60% complete</p>
            </div>
            <div className="rounded-xl border bg-background p-5">
              <p className="text-muted-foreground text-xs tracking-widest uppercase">Next tasks</p>
              <ul className="mt-4 space-y-3 text-sm">
                <li className="text-muted-foreground flex items-center gap-3 line-through"><span className="bg-primary text-primary-foreground grid size-5 place-items-center rounded-full"><Check className="size-3" /></span>Choose three projects</li>
                <li className="flex items-center gap-3"><Circle className="text-delta size-5" /> Write case studies</li>
                <li className="flex items-center gap-3"><Circle className="text-muted-foreground size-5" /> Build homepage</li>
              </ul>
            </div>
          </div>

          <div className="rounded-xl border bg-background p-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-sm font-medium"><CalendarDays className="text-delta size-4" /> This week</div>
              <span className="text-muted-foreground font-mono text-xs">SEP 7–11</span>
            </div>
            <div className="mt-6 grid gap-2 sm:grid-cols-5">
              {DAYS.map((day, index) => (
                <div key={day} className="flex min-w-0 items-center gap-3 sm:block">
                  <p className={`w-8 shrink-0 font-mono text-[0.65rem] sm:w-auto sm:text-center ${index === 2 ? "text-delta" : "text-muted-foreground"}`}>{day}</p>
                  <div className={`min-w-0 flex-1 rounded-lg border p-2 sm:mt-2 sm:min-h-52 ${index === 2 ? "border-delta/50 bg-delta/5" : "bg-card"}`}>
                    {index === 0 ? <Task label="Pick projects" /> : null}
                    {index === 1 ? <Task label="Outline copy" /> : null}
                    {index === 2 ? <Task label="Write case studies" active /> : null}
                    {index === 3 ? <Task label="Build homepage" /> : null}
                    {index === 4 ? <Task label="Review & publish" /> : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Task({ label, active = false }: { label: string; active?: boolean }) {
  return <div className={`rounded-md border px-1.5 py-2 text-[0.7rem] leading-snug xl:text-xs ${active ? "border-delta/40 bg-delta/10" : "bg-background"}`}>{label}</div>;
}
