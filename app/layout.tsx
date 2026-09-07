import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";

import { Footer } from "@/components/footer";
import "@/assets/styles/globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const appName = process.env.NEXT_PUBLIC_APP_NAME ?? "HumanKa";

const themeScript = `
  (function () {
    var theme = "light";

    try {
      var savedTheme = localStorage.getItem("humanka-theme");
      theme = savedTheme === "light" || savedTheme === "dark"
        ? savedTheme
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    } catch (error) {
      theme = window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }

    document.documentElement.dataset.theme = theme;
  })();
`;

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
  },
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
      className={`${geistSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-svh flex-col antialiased">
        <Script id="theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
        {/* The only full-viewport box in the tree. Route-group layouts fill the
            space this leaves above the footer with `flex-1` — a second
            `min-h-svh` further down makes the page overflow by exactly the
            footer's height, which reads as a phantom scroll. Each route group
            renders its own <main>, so this wrapper stays a plain div. */}
        <div className="flex flex-1 flex-col">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
