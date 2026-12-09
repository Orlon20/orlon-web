import { readCodeRelease } from "@/lib/admin/code-release-store"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const PUBLIC_CACHE =
  "public, max-age=30, s-maxage=60, stale-while-revalidate=300"

export async function GET(request?: Request) {
  const rl = await checkRateLimit(
    "RATE_API",
    `code-release:${clientNetworkKey(
      request ?? new Request("https://orlon.local/api/orlon/code-release")
    )}`
  )
  if (!rl.success) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      {
        status: 429,
        headers: { "Cache-Control": "no-store", "Retry-After": "60" },
      }
    )
  }

  const release = await readCodeRelease()
  if (!release) {
    return NextResponse.json(
      { version: null },
      { headers: { "Cache-Control": "no-store" } }
    )
  }

  return NextResponse.json(
    {
      version: release.version,
      releaseNotes: release.releaseNotes,
      publishedAt: release.publishedAt,
      windows: release.windows
        ? { filename: release.windows.filename, size: release.windows.size }
        : undefined,
      linux: release.linux
        ? { filename: release.linux.filename, size: release.linux.size }
        : undefined,
    },
    { headers: { "Cache-Control": PUBLIC_CACHE } }
  )
}
