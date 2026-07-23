import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // hide the dev-tools badge (bottom-left "N") — dev-only UI, but it sits
  // exactly where our organics live and reads as clutter
  devIndicators: false,
};

export default nextConfig;
