import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native / heavy server-only packages are loaded from node_modules at runtime.
  serverExternalPackages: ["@napi-rs/canvas", "@google/genai"],
};

export default nextConfig;
