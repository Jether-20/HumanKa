import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Settings" };

export default async function UserProfilePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) redirect("/sign-in");

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-2">Manage your account settings and preferences.</p>
      </header>
      <ProfileForm user={{
        firstName: session.user.firstName,
        lastName: session.user.lastName,
        middleName: session.user.middleName ?? "",
        username: session.user.username ?? "",
        birthdate: new Date(session.user.birthdate).toISOString().slice(0, 10),
        email: session.user.email,
        image: session.user.image ?? null,
      }} />
    </div>
  );
}
