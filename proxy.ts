import { getSessionCookie } from "better-auth/cookies";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Reachable without a session. Each of these renders its own layout, and those
// layouts do the authoritative session check: the landing page and the auth
// pages both send an already-signed-in visitor on to the app.
const PUBLIC_PAGES = new Set(["/", "/sign-in", "/sign-up", "/verify-email"]);

// PWA plumbing the browser fetches without the session cookie: the manifest is
// requested credential-less, and the worker and its offline fallback must load
// before anyone signs in. Icons are already excluded by the matcher below.
const PWA_FILES = new Set(["/manifest.webmanifest", "/sw.js", "/~offline"]);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // The theme bootstrap must also load on sign-in pages without a session.
  if (
    PUBLIC_PAGES.has(pathname) ||
    PWA_FILES.has(pathname) ||
    pathname === "/theme.js"
  ) {
    return NextResponse.next();
  }

  // Optimistic cookie presence check for every other matched (protected) route.
  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Run on everything except the auth API, Next internals and static assets.
    "/((?!api|_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
