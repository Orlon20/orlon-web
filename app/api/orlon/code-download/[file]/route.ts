import {
  readCodeRelease,
  serveCodeArtifact,
} from "@/lib/admin/code-release-store"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const FILES: Record<
  string,
  {
    filename: string
    mime: string
    envUrlKey: string
    platform: "windows" | "linux"
  }
> = {
  "orlon-code-win-x64.exe": {
    filename: "orlon-code-win-x64.exe",
    mime: "application/vnd.microsoft.portable-executable",
    envUrlKey: "ORLON_CODE_WINDOWS_URL",
    platform: "windows",
  },
  "orlon-code-linux-x86_64.AppImage": {
    filename: "orlon-code-linux-x86_64.AppImage",
    mime: "application/x-executable",
    envUrlKey: "ORLON_CODE_LINUX_URL",
    platform: "linux",
  },
}

async function handle(
  request: Request,
  context: { params: Promise<{ file: string }> },
  headOnly: boolean
) {
  const { file } = await context.params
  const entry = FILES[file]
  if (!entry) {
    return NextResponse.json({ error: "File not found." }, { status: 404 })
  }

  const release = await readCodeRelease()
  const artifact = release?.[entry.platform]
  const remoteUrl =
    artifact?.url ||
    (artifact?.storageKey ? undefined : process.env[entry.envUrlKey]?.trim())

  return serveCodeArtifact(request, {
    filename: entry.filename,
    storageKey: artifact?.storageKey,
    mime: entry.mime,
    remoteUrl,
    headOnly,
  })
}

export async function GET(
  request: Request,
  context: { params: Promise<{ file: string }> }
) {
  return handle(request, context, false)
}

export async function HEAD(
  request: Request,
  context: { params: Promise<{ file: string }> }
) {
  return handle(request, context, true)
}
