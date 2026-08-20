import type { Metadata } from "next";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  const user = session?.user;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">
        Welcome{user?.name ? `, ${user.name}` : ""} 👋
      </h1>
      <p className="text-muted-foreground mt-2">
        You&apos;re signed in. Your task board and goals will live here.
      </p>
    </div>
  );
}
