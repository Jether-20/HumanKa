import { Section, SectionHeading } from "@/components/marketing/section";

const LIMITS = [
  {
    term: "It does not diagnose you.",
    body: "It measures button clicks, not mental states. Burnout, stress, and drive are not fields in a database.",
  },
  {
    term: "It does not watch your machine.",
    body: "No keystroke logging, no screenshots, no app or browser monitoring. It only sees what you enter on the board.",
  },
  {
    term: "It does not see the work you did offline.",
    body: "A night spent working without opening the app is a night the log records as empty.",
  },
  {
    term: "It does not nag.",
    body: "No streaks to protect, no notifications engineered to pull you back in.",
  },
];

export function Limits() {
  return (
    <Section id="limits" className="border-t">
      {/* Deliberately the plainest section on the page: no cards, no accent
          colour, not even the dot the other eyebrows carry. This section is
          what makes the claims above it credible, and it earns that by
          visually refusing to sell. */}
      <p className="text-muted-foreground font-mono text-xs tracking-[0.2em] uppercase">
        What it does not do
      </p>
      <SectionHeading>The limits, stated plainly.</SectionHeading>

      <dl className="mt-14 max-w-4xl">
        {LIMITS.map((limit) => (
          <div
            key={limit.term}
            className="grid gap-2 border-t py-6 md:grid-cols-[18rem_1fr] md:gap-10"
          >
            <dt className="font-medium">{limit.term}</dt>
            <dd className="text-muted-foreground leading-relaxed">
              {limit.body}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
