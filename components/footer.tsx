import * as React from "react";

import { cn } from "@/lib/utils";

export function Footer({ className, ...props }: React.ComponentProps<"footer">) {
  const year = new Date().getFullYear();

  return (
    <footer
      className={cn(
        "mt-auto border-t py-6 text-center text-sm text-muted-foreground",
        className
      )}
      {...props}
    >
      <p>
        &copy; {year} &middot; Developed by{" "}
        <span className="font-medium text-foreground">Jether Bagor</span>. All
        rights reserved.
      </p>
    </footer>
  );
}
