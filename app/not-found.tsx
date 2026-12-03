import type { Metadata } from "next";
import Link from "next/link";
import { CircleOff, Flag, FolderKanban } from "lucide-react";

import { GoBackButton, MissingPath } from "@/app/missing-page";
import { Eyebrow } from "@/components/marketing/section";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/session";
import { homePathForRole } from "@/lib/utils";

export const metadata: Metadata = { title: "Page not found" };

/**
 * Root 404 for unmatched URLs and any notFound() call. The missing page is
 * drawn as a card in the board's Missed column, in the board's own styling.
 * Anonymous visitors to protected paths are redirected to sign-in by proxy.ts
 * before reaching this page, so it is mostly seen by signed-in users.
 */
export default async function NotFound() {
  const session = await getSession();
  const home = session ? homePathForRole(session.user.role) : "/";
  const homeLabel = !session ? "Go home" : session.user.role === "admin" ? "Back to overview" : "Back to board";

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href={home} className="text-brand text-xl font-bold tracking-tight">
            HumanKa
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center px-4 py-16 sm:px-6">
        <div className="mx-auto w-full max-w-xl text-center">
          <Eyebrow className="justify-center">Error · 404</Eyebrow>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
            This page isn&apos;t on the board.
          </h1>
          <p className="text-muted-foreground mx-auto mt-5 max-w-md leading-relaxed">
            The link may be old, or the page was moved or archived.
          </p>

          <section aria-label="Missed page" className="mx-auto mt-10 max-w-sm text-left">
            <header className="bg-card flex w-fit min-w-44 items-center gap-2 rounded-t-xl border border-b-0 px-4 py-3">
              <FolderKanban className="text-delta size-4" />
              <h2 className="text-sm font-semibold">Missed</h2>
              <span className="bg-secondary text-muted-foreground ml-auto rounded-full px-2 py-0.5 font-mono text-xs tabular-nums">
                1
              </span>
            </header>
            <div className="bg-card rounded-tr-xl rounded-b-xl border p-4">
              <div className="border-destructive/35 bg-destructive/10 text-destructive relative z-10 flex w-fit min-w-36 items-center gap-1.5 rounded-tl-xl rounded-tr-[1.75rem] border border-b-0 px-4 py-2 pr-7 text-[0.65rem] font-semibold tracking-wide uppercase">
                <Flag className="size-3" />
                High priority
              </div>
              <div className="bg-background -mt-px rounded-tr-xl rounded-b-xl border px-4 py-4 shadow-sm">
                <h3 className="text-base leading-snug font-semibold">
                  Open <MissingPath />
                </h3>
                <p className="text-destructive mt-3 flex items-center gap-1.5 font-mono text-xs">
                  <CircleOff className="size-3.5" />
                  not found · 404
                </p>
              </div>
            </div>
          </section>

          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href={home}>{homeLabel}</Link>
            </Button>
            <GoBackButton fallbackHref={home} />
          </div>
        </div>
      </main>
    </div>
  );
}
