import "server-only";

import { cache } from "react";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";

// Deduplicate layout/page checks within one render, never across requests.
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});
