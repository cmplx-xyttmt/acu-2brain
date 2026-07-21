import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "2brain",
    short_name: "2brain",
    description: "A second brain that trains the first one.",
    start_url: "/",
    display: "standalone",
    background_color: "#F4EFDD", // Verdant cream ground
    theme_color: "#17492F", // forest
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
