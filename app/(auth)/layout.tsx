import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { homePathForRole } from "@/lib/utils";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Authoritative check: already-authenticated users don't belong on auth pages.
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.emailVerified) {
    redirect(homePathForRole(session.user.role));
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
