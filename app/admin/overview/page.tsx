import type { Metadata } from "next";
import {
  CalendarCheck,
  CalendarCog,
  CalendarPlus,
  ChartNoAxesCombined,
  UserPlus,
  Users,
} from "lucide-react";

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const ADMIN_ACTIONS = [
  {
    title: "Manage members",
    description: "View member details and keep account information up to date.",
    icon: Users,
  },
  {
    title: "Invite members",
    description: "Bring new members into your workspace and help them get started.",
    icon: UserPlus,
  },
  {
    title: "Create schedules",
    description: "Build clear schedules that organize upcoming work and activities.",
    icon: CalendarPlus,
  },
  {
    title: "Assign schedules",
    description: "Match schedules with the members responsible for completing them.",
    icon: CalendarCheck,
  },
  {
    title: "Edit schedules",
    description: "Adjust schedule details as plans, priorities, and availability change.",
    icon: CalendarCog,
  },
  {
    title: "View reports",
    description: "Review workspace activity and understand how your team is progressing.",
    icon: ChartNoAxesCombined,
  },
] as const;

export const metadata: Metadata = {
  title: "Admin Overview",
};

export default function AdminOverviewPage() {
  return (
    <main className="flex-1 px-4 py-10 sm:px-6 lg:py-14">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <p className="text-brand font-mono text-xs font-semibold tracking-[0.18em] uppercase">
            Administration
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Admin overview
          </h1>
          <p className="text-muted-foreground mt-3 text-base leading-7 sm:text-lg">
            Manage your members, coordinate schedules, and review workspace
            performance from one place.
          </p>
        </div>

        <section aria-labelledby="admin-tools-heading" className="mt-10">
          <h2 id="admin-tools-heading" className="sr-only">
            Admin tools
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ADMIN_ACTIONS.map(({ title, description, icon: Icon }) => (
              <Card key={title} className="gap-5">
                <CardHeader>
                  <div className="bg-secondary text-brand mb-4 grid size-11 place-items-center rounded-lg">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-lg">{title}</CardTitle>
                  <CardDescription className="mt-1 leading-6">
                    {description}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
