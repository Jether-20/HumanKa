import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { SmoothScroll } from "@/components/marketing/smooth-scroll";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { auth } from "@/lib/auth";
import { homePathForRole } from "@/lib/utils";

export default async function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // `/` is public, so the proxy waves everyone through and the authoritative
  // check happens here. A signed-in visitor wants the board, not the pitch.
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.emailVerified) {
    redirect(homePathForRole(session.user.role));
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* Translucent rather than opaque: the page background and the header
          differ by too little to read as separate surfaces, so the bottom
          hairline is what actually separates them. */}
      <header className="bg-background/80 sticky top-0 z-50 border-b backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="text-brand text-xl font-bold tracking-tight">
            HumanKa
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm">
              <Link href="/sign-in">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/sign-up">
                {/* The full label crowds the header on narrow phones. */}
                <span className="max-[390px]:hidden">Start planning</span>
                <span className="min-[390px]:hidden">Start</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <SmoothScroll />
    </div>
  );
}
