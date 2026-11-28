import bundleAnalyzer from "@next/bundle-analyzer"
import type { NextConfig } from "next"

// Configure bundle analyzer and wrap the Next config factory
const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
})

// Dev-only: hosts allowed to load the dev server and its HMR socket. Next
// blocks these cross-origin by default, which silently stops pages from
// hydrating when they are opened on 127.0.0.1 instead of localhost. No effect
// on builds.
const devAllowedOrigins = [
  "127.0.0.1",
  ...(process.env.ORLON_DEV_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]

const nextConfig: NextConfig = withBundleAnalyzer({
  output: "standalone",
  devIndicators: false,
  ...(devAllowedOrigins.length > 0 && {
    allowedDevOrigins: devAllowedOrigins,
  }),
  turbopack: {},
  experimental: {
    optimizePackageImports: ["@phosphor-icons/react"],
  },
  serverExternalPackages: ["shiki", "vscode-oniguruma"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        port: "",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
})

export default nextConfig

import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
