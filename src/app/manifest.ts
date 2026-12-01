import type { MetadataRoute } from "next";
import { palette } from "@/theme/tokens";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Dragon Command",
    short_name: "Dragon",
    description: "Life command center: what now, what's next, nothing dropped.",
    start_url: "/bridge",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: palette.void,
    theme_color: palette.void,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
