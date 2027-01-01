import Link from "next/link";
import { redirect } from "next/navigation";

import { MainNav } from "@/components/main-nav";
import { MobileSidebar } from "@/components/mobile-sidebar";
import { ProfileMenu } from "@/components/profile-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { TimerAutoPause } from "@/components/timer-auto-pause";
import { ConfirmProvider } from "@/components/confirm-dialog";
import { CountdownAlert } from "@/components/countdown-alert";
import { TimeZoneSync } from "@/components/time-zone-sync";
import { getSession } from "@/lib/session";

export default async function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  // Authoritative session check for the protected app shell. Proxy already
  // does an optimistic cookie check; this validates the session for real.
  const session = await getSession();
  if (!session) {
    redirect("/sign-in");
  }
  if (session.user.role === "admin") {
    redirect("/admin/overview");
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:gap-6 sm:px-6">
          <div className="flex shrink-0 items-center gap-2">
            <MobileSidebar />
            <Link
              href="/dashboard"
              className="text-brand text-xl font-bold tracking-tight"
            >
              HumanKa
            </Link>
          </div>
          <div className="hidden flex-1 justify-center md:flex">
            <MainNav />
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <ProfileMenu name={`${session.user.firstName} ${session.user.lastName}`} email={session.user.email} image={session.user.image ?? null} />
          </div>
        </div>
      </header>
      <main className="flex-1 px-4 py-8 sm:px-6"><ConfirmProvider>{children}</ConfirmProvider></main>
      {session.user.timeZone ? null : <TimeZoneSync />}
      <TimerAutoPause />
      <CountdownAlert />
    </div>
  );
}
