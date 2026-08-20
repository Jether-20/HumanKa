import { Eyebrow, Section, SectionHeading } from "@/components/marketing/section";

const STEPS = [
  {
    title: "Use the board normally.",
    body: "Create tasks, set due dates, move cards. No extra logging, no timers to remember to start.",
  },
  {
    title: "The log accumulates.",
    body: "Each action is recorded as an immutable event. The board you see is a projection of that log.",
  },
  {
    title: "Patterns appear.",
    body: "Once there is enough history, the dashboard reports what changed relative to your own baseline.",
  },
];

export function HowItWorks() {
  return (
    <Section id="how-it-works" className="border-t">
      <Eyebrow>How it works</Eyebrow>
      <SectionHeading>Three steps, two of which you do not do.</SectionHeading>

      {/* A vertical rule with dot markers: the same log the product keeps, read
          top to bottom. The rule is drawn on the list so it stops at the last
          item rather than running past it. */}
      <ol className="border-border mt-14 max-w-3xl space-y-10 border-l pl-8 sm:pl-10">
        {STEPS.map((step, index) => (
          <li key={step.title} className="relative">
            <span
              aria-hidden
              className="bg-delta ring-background absolute top-2 -left-[calc(2rem+4.5px)] size-2.5 rounded-full ring-4 sm:-left-[calc(2.5rem+4.5px)]"
            />
            <p className="text-muted-foreground font-mono text-xs tracking-widest">
              {String(index + 1).padStart(2, "0")}
            </p>
            <h3 className="mt-2 text-xl font-semibold tracking-tight">
              {step.title}
            </h3>
            <p className="text-muted-foreground mt-2 leading-relaxed">
              {step.body}
            </p>
          </li>
        ))}
      </ol>

      <p className="bg-card text-muted-foreground mt-12 max-w-3xl rounded-xl border p-6 leading-relaxed">
        The first two weeks look like an ordinary kanban board. The insights need
        a baseline before they mean anything, and HumanKa will say so rather than
        showing you noise.
      </p>
    </Section>
  );
}
