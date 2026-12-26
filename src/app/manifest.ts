import type { MetadataRoute } from "next";
import { asset } from "@/lib/asset";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: asset("/"), start_url: asset("/dashboard/"), scope: asset("/"), display: "standalone",
    name: "Tosder", short_name: "Tosder",
    description: "Plan your own trips, organise them with friends and family, and share the journey.",
    background_color: "#ffffff", theme_color: "#0077ff",
    icons: [
      { src: asset("/icon-192.png"), sizes: "192x192", type: "image/png" },
      { src: asset("/icon-512.png"), sizes: "512x512", type: "image/png" },
      { src: asset("/icon-maskable.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
