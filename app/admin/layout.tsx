import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ProfileMenu } from "@/components/profile-menu";
import { auth } from "@/lib/auth";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) {
    redirect("/sign-in");
  }
  if (session.user.role !== "admin") {
    redirect("/dashboard");
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="flex items-center justify-between gap-6 px-4 py-3 sm:px-6">
          <Link
            href="/admin/overview"
            className="text-brand flex items-center gap-3 text-xl font-bold tracking-tight"
          >
            HumanKa
            <span className="text-muted-foreground border-l pl-3 text-sm font-medium tracking-normal">
              Administration
            </span>
          </Link>
          <ProfileMenu name={`${session.user.firstName} ${session.user.lastName}`} email={session.user.email} image={session.user.image ?? null} />
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
