import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";

import { Footer } from "@/components/footer";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import "@/assets/styles/globals.css";

// Poppins is not a variable font, so each weight the UI uses is loaded
// explicitly: font-normal, font-medium, font-semibold and font-bold.
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const appName = process.env.NEXT_PUBLIC_APP_NAME ?? "HumanKa";

export const metadata: Metadata = {
  title: {
    default: appName,
    template: `%s | ${appName}`,
  },
  description:
    process.env.NEXT_PUBLIC_APP_DESCRIPTION ??
    "A modern personal task tracker built with Next.js",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: appName,
    statusBarStyle: "default",
  },
};

// Colors the Android/desktop title bar; matches --background in each theme.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7fbfa" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1413" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={poppins.variable}
      suppressHydrationWarning
    >
      <head>
        {/* External async scripts are managed as React resources on navigation.
            Block first paint until the saved theme is applied where supported. */}
        <script src="/theme.js" async blocking="render" />
      </head>
      <body className="flex min-h-svh flex-col antialiased">
        {/* The only full-viewport box in the tree. Route-group layouts fill the
            space this leaves above the footer with `flex-1` — a second
            `min-h-svh` further down makes the page overflow by exactly the
            footer's height, which reads as a phantom scroll. Each route group
            renders its own <main>, so this wrapper stays a plain div. */}
        <div className="flex flex-1 flex-col">{children}</div>
        <Footer />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
