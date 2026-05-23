import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Allow up to 500 MB uploads
    serverActions: {
      bodySizeLimit: "500mb",
    },
  },
  // Keep Remotion's server-only packages out of the client bundle
  serverExternalPackages: [
    "@remotion/renderer",
    "@remotion/bundler",
    "@remotion/cli",
  ],
};

export default nextConfig;
