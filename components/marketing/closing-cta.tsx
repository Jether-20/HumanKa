import Link from "next/link";

import { Reveal } from "@/components/marketing/reveal";
import { Section } from "@/components/marketing/section";
import { Button } from "@/components/ui/button";

export function ClosingCta() {
  return (
    <Section className="border-t">
      <Reveal className="bg-card rounded-2xl border px-6 py-14 text-center sm:px-14 sm:py-20">
        <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">Make progress on what matters.</h2>
        <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-lg">Bring your goals, tasks, and plans together—and take the next step today.</p>
        <Button asChild size="lg" className="mt-9"><Link href="/sign-up">Start planning</Link></Button>
      </Reveal>
    </Section>
  );
}
