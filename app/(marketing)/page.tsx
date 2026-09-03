import type { Metadata } from "next";

import { ClosingCta } from "@/components/marketing/closing-cta";
import { Features } from "@/components/marketing/features";
import { Hero } from "@/components/marketing/hero";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { Insights } from "@/components/marketing/insights";
import { Problem } from "@/components/marketing/problem";

const title = "HumanKa — Turn your goals into a plan";
const description =
  "Bring your goals, tasks, and plans into one clear system so you always know what matters and what to do next.";

export const metadata: Metadata = {
  // `absolute` opts out of the root layout's `%s | HumanKa` template, which
  // would otherwise render the product name twice in this title.
  title: { absolute: title },
  description,
  openGraph: {
    title,
    description,
    type: "website",
  },
};

export default function LandingPage() {
  return (
    <>
      <Hero />
      <Problem />
      <Features />
      <HowItWorks />
      <Insights />
      <ClosingCta />
    </>
  );
}
