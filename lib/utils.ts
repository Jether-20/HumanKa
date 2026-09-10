import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Only allow same-origin relative redirect targets (guards against open
 * redirects via a crafted `callbackUrl`). Falls back to `fallback`.
 */
export function safeRedirectPath(path?: string | null, fallback = "/dashboard") {
  if (path && path.startsWith("/") && !path.startsWith("//")) {
    return path;
  }
  return fallback;
}

export function homePathForRole(role?: string | null) {
  return role === "admin" ? "/admin/overview" : "/dashboard";
}
