import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    agentUpgrade: "security",
  },
  allowedDevOrigins: ["192.168.0.99","5480-deb13.lan.com"],
};

export default nextConfig;
