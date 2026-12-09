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
  poweredByHeader: false,
  devIndicators: false,
  ...(devAllowedOrigins.length > 0 && {
    allowedDevOrigins: devAllowedOrigins,
  }),
  turbopack: {},
  experimental: {
    optimizePackageImports: ["@phosphor-icons/react"],
    // Every page is dynamic (the layout reads the session), and by default
    // the client keeps none of them, so switching back to a tab waited on
    // the server again. Recently visited pages are now reused for 30s, and
    // pages warmed by NavPrefetch (router.prefetch) for 5 minutes.
    staleTimes: {
      dynamic: 30,
      static: 300,
    },
  },
  serverExternalPackages: ["shiki"],
  async headers() {
    // HSTS belongs on the real HTTPS origin. Sending it from `next dev` on
    // http://localhost can pin the browser to HTTPS for local development.
    const transportSecurity =
      process.env.NODE_ENV === "production"
        ? [
            {
              key: "Strict-Transport-Security",
              value: "max-age=63072000; includeSubDomains",
            },
          ]
        : []
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          ...transportSecurity,
        ],
      },
    ]
  },
  images: {
    localPatterns: [
      {
        pathname: "/**",
      },
    ],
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

// Bindings come from wrangler.jsonc. One of them (`WEB`) is marked remote, so
// reading them needs an authenticated wrangler session. A local preview has no
// such session and needs none: ORLON_LOCAL_PREVIEW=1 builds with local
// bindings only, which is what scripts/dev-standalone.sh uses. Deploys never
// set it, so production keeps the real remote binding.
import("@opennextjs/cloudflare").then((m) =>
  m.initOpenNextCloudflareForDev(
    process.env.ORLON_LOCAL_PREVIEW === "1"
      ? { remoteBindings: false }
      : undefined
  )
);
