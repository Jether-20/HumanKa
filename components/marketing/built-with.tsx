import { Eyebrow, Section } from "@/components/marketing/section";

const STACK = ["Next.js", "TypeScript", "PostgreSQL", "Prisma", "Zod"];

export function BuiltWith() {
  return (
    <Section id="built-with" className="border-t py-16 sm:py-20">
      <Eyebrow>Built with</Eyebrow>

      <ul className="mt-6 flex flex-wrap gap-2">
        {STACK.map((item) => (
          <li
            key={item}
            className="bg-secondary rounded-md border px-3 py-1.5 font-mono text-xs"
          >
            {item}
          </li>
        ))}
      </ul>

      <p className="text-muted-foreground mt-6 max-w-2xl leading-relaxed">
        Event-sourced task history. Weighted goal progress with velocity-based
        completion forecasting.
      </p>
    </Section>
  );
}
