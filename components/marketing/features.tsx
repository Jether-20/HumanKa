import { Eyebrow, Section, SectionHeading } from "@/components/marketing/section";

const FEATURES = [
  {
    index: "01",
    title: "A board that remembers",
    body: [
      "To Do, In Progress, Completed — the board works the way you expect. Underneath, every transition is written to an append-only log with its timestamp. Nothing is overwritten, so nothing has to be reconstructed from memory later.",
    ],
  },
  {
    index: "02",
    title: "Goals that project, not just report",
    body: [
      "Group tasks and subtasks under a goal. Progress is weighted by effort, not by count, so a five-minute subtask does not inflate the bar as much as a six-hour one.",
      "From your completion rate over the last two weeks, HumanKa projects the date you will actually finish and compares it to the date you said you would. The gap between those two numbers is the one worth looking at.",
    ],
  },
  {
    index: "03",
    title: "Patterns, not labels",
    body: [
      "HumanKa will not tell you that you are a procrastinator. It will tell you that you started 68% of last month\u2019s tasks in the final fifth of their available time, and let you decide what that means.",
      "Every number is measured against your own ninety-day baseline. There is no leaderboard and no comparison to strangers, because a habit is only meaningful relative to your own.",
    ],
  },
];

export function Features() {
  return (
    <Section id="features" className="border-t">
      <Eyebrow>What it is</Eyebrow>
      <SectionHeading>
        A kanban board on the surface. A record underneath.
      </SectionHeading>

      <div className="mt-14 grid gap-6 lg:grid-cols-3">
        {FEATURES.map((feature) => (
          <article
            key={feature.index}
            className="bg-card flex flex-col rounded-xl border p-6"
          >
            <span className="text-delta font-mono text-xs tracking-widest">
              {feature.index}
            </span>
            <h3 className="mt-4 text-xl font-semibold tracking-tight">
              {feature.title}
            </h3>
            <div className="mt-4 space-y-4">
              {feature.body.map((paragraph) => (
                <p
                  key={paragraph.slice(0, 24)}
                  className="text-muted-foreground leading-relaxed"
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}
