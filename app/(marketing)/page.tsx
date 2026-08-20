import type { Metadata } from "next";

import { BuiltWith } from "@/components/marketing/built-with";
import { Calibration } from "@/components/marketing/calibration";
import { ClosingCta } from "@/components/marketing/closing-cta";
import { Faq } from "@/components/marketing/faq";
import { Features } from "@/components/marketing/features";
import { Hero } from "@/components/marketing/hero";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { Insights } from "@/components/marketing/insights";
import { Limits } from "@/components/marketing/limits";
import { Problem } from "@/components/marketing/problem";

const title = "HumanKa — Task tracking that remembers how you worked";
const description =
  "A kanban board with an append-only history. Track tasks and goals, then see start latency, workload, and estimate drift measured against your own baseline.";

export const metadata: Metadata = {
  // `absolute` opts out of the root layout's `%s | HumanKa` template, which
  // would otherwise render the product name twice in this title.
  title: { absolute: title },
  description,
  openGraph: {
    title,
    description:
      "Most task apps overwrite your history. This one keeps it, then shows you the patterns.",
    type: "website",
  },
};

export default function LandingPage() {
  return (
    <>
      <Hero />
      <Problem />
      <Features />
      <Insights />
      <HowItWorks />
      <Limits />
      <Calibration />
      <BuiltWith />
      <Faq />
      <ClosingCta />
    </>
  );
}
