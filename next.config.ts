import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.E2E_MODE === "development" ? ".next/e2e-dev" : ".next",
};

export default nextConfig;
