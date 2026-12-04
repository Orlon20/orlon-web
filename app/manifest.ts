import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Orlon",
    short_name: "Orlon",
    description:
      "Research with sources, write, code, generate images, and build in 3D.",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icon-192.png?v=sculpted-2", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png?v=sculpted-2", sizes: "512x512", type: "image/png" },
    ],
  }
}
