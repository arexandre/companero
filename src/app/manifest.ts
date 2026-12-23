import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Compañero",
    short_name: "Compañero",
    description: "Tu compañero para cuidar tu alimentación.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f5ef",
    theme_color: "#f7f5ef"
  };
}
