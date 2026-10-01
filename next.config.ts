import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static HTML export; the Bun server (server/main.ts) serves it with /ws and /api.
  output: "export",
  images: { unoptimized: true },
  allowedDevOrigins: ['hylmi.edge.autosmartparking.com'],
};

export default nextConfig;
