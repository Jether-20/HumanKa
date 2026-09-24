import type { Metadata } from "next";

export const metadata: Metadata = { title: "Goals" };

export default function GoalsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Goals</h1>
        <p className="text-muted-foreground mt-2 text-sm">Your goals start here.</p>
      </header>
      <div className="rounded-xl border border-dashed p-8 text-center">
        <p className="font-medium">Goals are coming soon</p>
        <p className="text-muted-foreground mt-1 text-sm">A place to plan what you want to achieve.</p>
      </div>
    </div>
  );
}
