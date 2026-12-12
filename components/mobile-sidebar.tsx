"use client";

import { PanelLeft, PanelLeftClose } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

import { MainNav } from "@/components/main-nav";
import { Button } from "@/components/ui/button";

// Matches Tailwind's `md` breakpoint, where the inline header nav takes over.
const DESKTOP_QUERY = "(min-width: 48rem)";

export function MobileSidebar() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const close = () => dialogRef.current?.close();

  // A modal dialog keeps the rest of the page inert even when CSS hides it, so
  // close the drawer if the viewport grows past the mobile breakpoint.
  useEffect(() => {
    const query = window.matchMedia(DESKTOP_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) dialogRef.current?.close();
    };
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 md:hidden"
        aria-label="Open sidebar"
        title="Open sidebar"
        onClick={() => dialogRef.current?.showModal()}
      >
        <PanelLeft className="size-5" aria-hidden="true" />
      </Button>

      <dialog
        ref={dialogRef}
        aria-label="Sidebar"
        // The panel fills the dialog box, so a click whose target is the
        // dialog itself landed on the backdrop.
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="bg-background text-foreground m-0 h-dvh max-h-none w-60 max-w-[70vw] border-r p-0 transition-transform duration-200 backdrop:bg-black/40 starting:open:-translate-x-full md:hidden"
      >
        <div className="flex h-full flex-col gap-3 px-3 py-3">
          <div className="flex items-center justify-between border-b pb-3 pl-1">
            <Link
              href="/dashboard"
              onClick={close}
              className="text-brand text-lg font-bold tracking-tight"
            >
              HumanKa
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Close sidebar"
              title="Close sidebar"
              onClick={close}
            >
              <PanelLeftClose className="size-5" aria-hidden="true" />
            </Button>
          </div>
          <MainNav vertical onNavigate={close} />
        </div>
      </dialog>
    </>
  );
}
