import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/marketing/section";

/**
 * One task's whole life, in the events the board would actually write. Chosen
 * so the three numbers in the strip below are readable straight off the rows:
 * the gap to the first touch, the two deadline pushes, the late timestamps.
 */
const EVENTS = [
  {
    date: "Aug 06",
    time: "09:14:02",
    type: "TASK_CREATED",
    detail: "Draft Q3 report",
    meta: "due Aug 20",
  },
  {
    date: "Aug 17",
    time: "23:41:55",
    type: "DUE_DATE_MOVED",
    detail: "Aug 20 → Aug 27",
  },
  {
    date: "Aug 19",
    time: "23:08:10",
    type: "TASK_MOVED",
    detail: "To Do → In Progress",
  },
  {
    date: "Aug 24",
    time: "22:52:31",
    type: "DUE_DATE_MOVED",
    detail: "Aug 27 → Sep 03",
  },
  {
    date: "Aug 26",
    time: "01:19:44",
    type: "TASK_MOVED",
    detail: "In Progress → Completed",
  },
];

const DERIVED = [
  "13d 14h to first touch",
  "2 deadline pushes",
  "3 of 5 events after 10 PM",
];

export function Hero() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 sm:pb-28">
      <div className="grid items-center gap-14 lg:grid-cols-2 lg:gap-16">
        <div>
          <Eyebrow>Append-only task history</Eyebrow>

          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Your task board already knows how you work.
          </h1>

          <p className="text-muted-foreground mt-6 max-w-xl text-lg leading-relaxed">
            HumanKa is a kanban tracker that never throws away a state change.
            Every move is timestamped and kept, so the board can tell you when
            you start, how long you stall, and what you commit to versus what
            you actually finish.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href="/sign-up">Start tracking</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="#surfaces">See the sample board</Link>
            </Button>
          </div>
        </div>

        {/* The pitch, shown rather than described: five rows of raw board
            events, and the strip underneath is everything they already imply. */}
        <div className="bg-card overflow-hidden rounded-xl border">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="font-mono text-xs tracking-widest uppercase">
              event_log
            </span>
            <span className="text-delta flex items-center gap-2 font-mono text-xs">
              <span aria-hidden className="bg-delta size-1.5 rounded-full" />
              append-only
            </span>
          </div>

          <ol className="divide-border divide-y">
            {EVENTS.map((event, index) => (
              <li
                key={`${event.date}${event.time}`}
                style={{ animationDelay: `${index * 110}ms` }}
                className="motion-safe:animate-log-in grid gap-x-4 gap-y-1 px-4 py-3 font-mono text-xs sm:grid-cols-[8.5rem_10rem_1fr] sm:text-[0.8125rem]"
              >
                <span className="text-muted-foreground">
                  {event.date}{" "}
                  <span className="tabular-nums">{event.time}</span>
                </span>
                <span className="text-delta">{event.type}</span>
                <span className="text-foreground">
                  {event.detail}
                  {event.meta ? (
                    <span className="text-muted-foreground">
                      {" "}
                      · {event.meta}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>

          <div className="bg-secondary border-t px-4 py-3">
            <p className="text-muted-foreground font-mono text-xs">
              <span className="text-foreground">derived</span>
              {DERIVED.map((item) => (
                <span key={item}> · {item}</span>
              ))}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
