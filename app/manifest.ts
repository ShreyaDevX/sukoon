import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sukoon",
    short_name: "Sukoon",
    description: "Check-ins and care between psychiatry appointments",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f4ef",
    theme_color: "#4a7c78",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
