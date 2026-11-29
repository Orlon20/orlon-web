import { readCodeRelease } from "@/lib/admin/code-release-store"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

export async function GET() {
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
    { headers: { "Cache-Control": "no-store" } }
  )
}
