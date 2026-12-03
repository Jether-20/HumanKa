"use client";

import { useRouter, usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

/** The URL that missed, shown as the task title on the 404 card. */
export function MissingPath() {
  const pathname = usePathname();
  return <span className="font-mono break-all">{pathname}</span>;
}

/**
 * History back when there is somewhere to go back to; a visitor who opened the
 * broken link directly (new tab, bookmark) goes to their home page instead.
 */
export function GoBackButton({ fallbackHref }: { fallbackHref: string }) {
  const router = useRouter();
  return (
    <Button
      variant="outline"
      size="lg"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallbackHref))}
    >
      <ArrowLeft />
      Go back
    </Button>
  );
}
