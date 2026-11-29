import {
  buildElectronManifestYaml,
  readCodeRelease,
  serveCodeArtifact,
} from "@/lib/admin/code-release-store"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

async function handle(
  request: Request,
  context: { params: Promise<{ filename: string }> },
  headOnly: boolean
) {
  const { filename } = await context.params
  const release = await readCodeRelease()
  const baseUrl = new URL(request.url).origin

  if (filename === "latest.yml") {
    if (!release?.version || !release.windows) {
      return NextResponse.json({ error: "No Windows release." }, { status: 404 })
    }
    return new NextResponse(
      headOnly ? null : buildElectronManifestYaml(release, release.windows, baseUrl),
      {
        status: 200,
        headers: {
          "Content-Type": "text/yaml; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    )
  }

  if (filename === "latest-linux.yml") {
    if (!release?.version || !release.linux) {
      return NextResponse.json({ error: "No Linux release." }, { status: 404 })
    }
    return new NextResponse(
      headOnly ? null : buildElectronManifestYaml(release, release.linux, baseUrl),
      {
        status: 200,
        headers: {
          "Content-Type": "text/yaml; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    )
  }

  const isWin = filename === "orlon-code-win-x64.exe"
  const isLinux = filename === "orlon-code-linux-x86_64.AppImage"
  if (!isWin && !isLinux) {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }

  const remoteUrl = isWin ? release?.windows?.url : release?.linux?.url
  return serveCodeArtifact(request, {
    filename,
    mime: isWin
      ? "application/vnd.microsoft.portable-executable"
      : "application/x-executable",
    remoteUrl,
    headOnly,
  })
}

export async function GET(
  request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  return handle(request, context, false)
}

export async function HEAD(
  request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  return handle(request, context, true)
}
