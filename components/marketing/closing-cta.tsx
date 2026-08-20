import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Section } from "@/components/marketing/section";

export function ClosingCta() {
  return (
    <Section className="border-t">
      <div className="bg-card rounded-xl border px-6 py-14 text-center sm:px-14 sm:py-20">
        <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Start the log today. Read it in a month.
        </h2>
        <p className="text-muted-foreground mt-5 text-lg">
          Free while in development. Your data stays yours.
        </p>
        <Button asChild size="lg" className="mt-9">
          <Link href="/sign-up">Create your board</Link>
        </Button>
      </div>
    </Section>
  );
}
