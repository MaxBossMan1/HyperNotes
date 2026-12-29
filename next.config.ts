import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Multipart headers add bytes beyond the 16 MiB backup file itself.
  experimental: {
    serverActions: { bodySizeLimit: "17mb" },
    proxyClientMaxBodySize: "17mb",
  },
  distDir: process.env.E2E_MODE === "development" ? ".next/e2e-dev" : ".next",
};

export default nextConfig;
