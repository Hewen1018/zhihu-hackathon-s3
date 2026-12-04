import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["msedge-tts"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
