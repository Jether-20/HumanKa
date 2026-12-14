import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HumanKa",
    short_name: "HumanKa",
    description: "A modern personal task tracker built with Next.js",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // Light theme tokens from assets/styles/globals.css.
    background_color: "#f7fbfa",
    theme_color: "#f7fbfa",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
