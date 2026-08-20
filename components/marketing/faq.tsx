import { Eyebrow, Section, SectionHeading } from "@/components/marketing/section";

const FAQ = [
  {
    question: "Is this just another kanban board?",
    answer: "The board is the input method. The point is the history it produces.",
  },
  {
    question: "How long before the insights are useful?",
    answer:
      "Roughly three weeks of regular use. Trend comparisons need about ninety days.",
  },
  {
    question: "Does it track me outside the app?",
    answer:
      "No. It reads the timestamps on your own board actions and nothing else.",
  },
  {
    question: "Will it tell me I am working too much?",
    answer:
      "It will tell you that you logged activity past 10 PM on fourteen of the last thirty days. The conclusion is yours.",
  },
  {
    question: "What happens to old tasks?",
    answer:
      "Nothing is deleted. Completed and archived tasks stay in the log because the history is the product.",
  },
  {
    question: "Can I export my data?",
    answer: "Yes. Full export of tasks, goals, and the raw event log.",
  },
];

export function Faq() {
  return (
    <Section id="faq" className="border-t">
      <Eyebrow>FAQ</Eyebrow>
      <SectionHeading>The questions that come up.</SectionHeading>

      {/* Native disclosure elements: keyboard and screen-reader behaviour for
          free, and no client component for what is six paragraphs of text. A
          <dl> would be the tempting markup here, but <dl> only accepts dt/dd
          (or a div wrapping them), so <details> cannot legally live inside one. */}
      <div className="mt-14 max-w-3xl">
        {FAQ.map((item) => (
          <details key={item.question} className="group border-t">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-medium [&::-webkit-details-marker]:hidden">
              {item.question}
              <span
                aria-hidden
                className="text-muted-foreground group-open:text-delta shrink-0 font-mono text-lg leading-none transition-transform group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="text-muted-foreground pb-5 leading-relaxed">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </Section>
  );
}
