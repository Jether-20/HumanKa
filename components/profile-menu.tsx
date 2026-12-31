"use client";

import { Loader2, LogOut, Settings, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

type ProfileMenuProps = {
  name: string | null;
  email: string;
  image: string | null;
};

export function ProfileMenu({ name, email, image }: ProfileMenuProps) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [failedImage, setFailedImage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function handleSignOut() {
    setPending(true);
    setSignOutFailed(false);
    try {
      // The client returns HTTP failures as `error` instead of throwing. The
      // session is still alive then, so /sign-in would bounce straight back.
      const { error } = await authClient.signOut();
      if (error) {
        setSignOutFailed(true);
        return;
      }
      router.push("/sign-in");
      router.refresh();
    } catch {
      setSignOutFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div ref={menuRef} className="relative flex items-center gap-3">
      {/* On phones the header has no room for the name; it still shows at the
          top of the menu, so hide it here rather than let it wrap. */}
      <span className="text-muted-foreground hidden text-sm whitespace-nowrap sm:inline">
        {name || email}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label="Open profile menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="overflow-hidden rounded-full"
      >
        {image && image !== failedImage ? (
          <Image
            src={image}
            alt=""
            width={36}
            height={36}
            unoptimized
            className="size-full object-cover"
            onError={() => setFailedImage(image)}
          />
        ) : (
          <UserRound className="size-5" />
        )}
      </Button>

      {open ? (
        <div
          role="menu"
          aria-label="Profile menu"
          className="bg-popover text-popover-foreground absolute top-full right-0 z-50 mt-2 w-72 rounded-lg border p-2 shadow-lg"
        >
          <div className="border-b px-2 py-2.5">
            <p className="truncate text-sm font-semibold">{name || "Account"}</p>
            <p className="text-muted-foreground mt-0.5 truncate text-xs">
              {email}
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/user/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm outline-none focus-visible:ring-2"
            >
              <Settings className="size-4" />
              Settings
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              disabled={pending}
              className="hover:bg-accent focus-visible:ring-ring flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-destructive outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50"
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogOut className="size-4" />
              )}
              Logout
            </button>
            {signOutFailed ? (
              <p role="alert" className="text-destructive px-2 py-1.5 text-xs">
                Could not log out. Please try again.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
