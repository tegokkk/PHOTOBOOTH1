import type { NextConfig } from "next";
import os from "node:os";

function getLocalLanHosts(): string[] {
  const hosts = new Set<string>(["localhost", "127.0.0.1"]);
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const net of entries || []) {
      if (net.family === "IPv4" && !net.internal && net.address) {
        hosts.add(net.address);
      }
    }
  }
  return Array.from(hosts);
}

const nextConfig: NextConfig = {
  allowedDevOrigins: getLocalLanHosts(),
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: [
    "@prisma/client",
    "prisma",
    "express",
    "cors",
    "express-rate-limit",
    "@aws-sdk/client-s3",
  ],
  async rewrites() {
    const externalBackendUrl =
      process.env.USE_EXTERNAL_BACKEND === "true"
        ? (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "")
        : "";

    if (externalBackendUrl) {
      return [
        {
          source: "/api/:path*",
          destination: `${externalBackendUrl}/api/:path*`,
        },
        {
          source: "/print/:path*",
          destination: `${externalBackendUrl}/api/print/:path*`,
        },
        {
          source: "/frames/:path*",
          destination: `${externalBackendUrl}/frames/:path*`,
        },
        {
          source: "/uploads/:path*",
          destination: `${externalBackendUrl}/uploads/:path*`,
        },
      ];
    }

    // Unified single-project deployment: /api/* is served directly by src/pages/api/[[...slug]].ts
    return [
      {
        source: "/print/:path*",
        destination: "/api/print/:path*",
      },
      {
        source: "/health",
        destination: "/api/health",
      },
      {
        source: "/ready",
        destination: "/api/ready",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
