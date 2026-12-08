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

  if (filename === "latest.yml" || filename === "latest-linux.yml") {
    const artifact =
      filename === "latest.yml" ? release?.windows : release?.linux
    const manifest =
      release &&
      artifact &&
      buildElectronManifestYaml(release, artifact, baseUrl)
    if (!manifest) {
      return NextResponse.json(
        { error: "No verified installer for this platform." },
        { status: 404 }
      )
    }
    return new NextResponse(headOnly ? null : manifest, {
      status: 200,
      headers: {
        "Content-Type": "text/yaml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    })
  }

  const isWin = filename === "orlon-code-win-x64.exe"
  const isLinux = filename === "orlon-code-linux-x86_64.AppImage"
  if (!isWin && !isLinux) {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }

  const artifact = isWin ? release?.windows : release?.linux
  const digest = new URL(request.url).searchParams.get("sha512")
  if (digest && digest !== artifact?.sha512) {
    return NextResponse.json(
      { error: "This installer has been superseded." },
      { status: 404 }
    )
  }

  const remoteUrl = artifact?.url
  return serveCodeArtifact(request, {
    filename,
    storageKey: artifact?.storageKey,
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
