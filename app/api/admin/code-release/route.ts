import { canUseAdminApi } from "@/lib/admin/access"
import { authJson, gateFailure } from "@/lib/admin/auth-response"
import {
  readCodeRelease,
  saveCodeRelease,
  writeReleaseArtifact,
  type CodeReleaseState,
} from "@/lib/admin/code-release-store"
import { getAdminGate } from "@/lib/admin/identity"
import { sameOrigin } from "@/lib/admin/request"
import { isRecentAdminAuth } from "@/lib/admin/session-store"
import { appendAudit } from "@/lib/admin/store"
import { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

function bumpPatchVersion(current?: string | null): string {
  if (!current) return "1.0.0"
  const m = current.match(/^(\d+)\.(\d+)\.(\d+)/)
  if (!m) return "1.0.1"
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`
}

export async function GET(request: NextRequest) {
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }
  if (!canUseAdminApi(gate, "GET", "/code/models")) {
    return authJson({ error: "Access denied." }, 403)
  }

  const release = await readCodeRelease()
  return authJson({ release }, 200)
}

export async function POST(request: NextRequest) {
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }
  if (!sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }
  if (!canUseAdminApi(gate, "POST", "/code/models")) {
    return authJson({ error: "Access denied." }, 403)
  }
  if (!isRecentAdminAuth(gate.session)) {
    return authJson(
      {
        error: "Confirm your authenticator code to continue.",
        code: "reauth_required",
      },
      403
    )
  }

  const contentType = request.headers.get("content-type") || ""
  const existing = await readCodeRelease()
  let version = ""
  let releaseNotes = ""
  let windowsUrl = ""
  let linuxUrl = ""
  let windowsMeta = existing?.windows
  let linuxMeta = existing?.linux

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData()
    version = String(form.get("version") || "").trim()
    releaseNotes = String(form.get("releaseNotes") || "").trim().slice(0, 2000)
    windowsUrl = String(form.get("windowsUrl") || "").trim()
    linuxUrl = String(form.get("linuxUrl") || "").trim()

    const winFile = form.get("windowsFile")
    if (winFile instanceof File && winFile.size > 0) {
      const buf = Buffer.from(await winFile.arrayBuffer())
      const info = await writeReleaseArtifact("orlon-code-win-x64.exe", buf)
      windowsMeta = {
        filename: "orlon-code-win-x64.exe",
        size: info.size,
        sha512: info.sha512,
        updatedAt: Date.now(),
      }
    } else if (windowsUrl && /^https:\/\//i.test(windowsUrl)) {
      windowsMeta = {
        filename: "orlon-code-win-x64.exe",
        size: existing?.windows?.size ?? 0,
        sha512: existing?.windows?.sha512 ?? "",
        url: windowsUrl,
        updatedAt: Date.now(),
      }
    }

    const linuxFile = form.get("linuxFile")
    if (linuxFile instanceof File && linuxFile.size > 0) {
      const buf = Buffer.from(await linuxFile.arrayBuffer())
      const info = await writeReleaseArtifact(
        "orlon-code-linux-x86_64.AppImage",
        buf
      )
      linuxMeta = {
        filename: "orlon-code-linux-x86_64.AppImage",
        size: info.size,
        sha512: info.sha512,
        updatedAt: Date.now(),
      }
    } else if (linuxUrl && /^https:\/\//i.test(linuxUrl)) {
      linuxMeta = {
        filename: "orlon-code-linux-x86_64.AppImage",
        size: existing?.linux?.size ?? 0,
        sha512: existing?.linux?.sha512 ?? "",
        url: linuxUrl,
        updatedAt: Date.now(),
      }
    }
  } else {
    const body = (await request.json().catch(() => null)) as {
      version?: string
      releaseNotes?: string
      windowsUrl?: string
      linuxUrl?: string
      windowsUploaded?: { size?: number; sha512?: string }
      linuxUploaded?: { size?: number; sha512?: string }
    } | null
    version = String(body?.version || "").trim()
    releaseNotes = String(body?.releaseNotes || "").trim().slice(0, 2000)
    if (
      body?.windowsUploaded &&
      Number.isFinite(body.windowsUploaded.size) &&
      (body.windowsUploaded.size ?? 0) > 0
    ) {
      windowsMeta = {
        filename: "orlon-code-win-x64.exe",
        size: Number(body.windowsUploaded.size),
        sha512: String(body.windowsUploaded.sha512 || ""),
        updatedAt: Date.now(),
      }
    } else if (body?.windowsUrl && /^https:\/\//i.test(body.windowsUrl)) {
      windowsMeta = {
        filename: "orlon-code-win-x64.exe",
        size: existing?.windows?.size ?? 0,
        sha512: existing?.windows?.sha512 ?? "",
        url: body.windowsUrl.trim(),
        updatedAt: Date.now(),
      }
    }
    if (
      body?.linuxUploaded &&
      Number.isFinite(body.linuxUploaded.size) &&
      (body.linuxUploaded.size ?? 0) > 0
    ) {
      linuxMeta = {
        filename: "orlon-code-linux-x86_64.AppImage",
        size: Number(body.linuxUploaded.size),
        sha512: String(body.linuxUploaded.sha512 || ""),
        updatedAt: Date.now(),
      }
    } else if (body?.linuxUrl && /^https:\/\//i.test(body.linuxUrl)) {
      linuxMeta = {
        filename: "orlon-code-linux-x86_64.AppImage",
        size: existing?.linux?.size ?? 0,
        sha512: existing?.linux?.sha512 ?? "",
        url: body.linuxUrl.trim(),
        updatedAt: Date.now(),
      }
    }
  }

  if (!version) {
    version = bumpPatchVersion(existing?.version)
  } else if (!SEMVER.test(version)) {
    return authJson(
      { error: "Enter a valid version like 1.0.1, or leave blank for auto." },
      400
    )
  }

  const nextState: CodeReleaseState = {
    version,
    ...(releaseNotes ? { releaseNotes } : {}),
    publishedAt: new Date().toISOString(),
    windows: windowsMeta,
    linux: linuxMeta,
  }
  const saved = await saveCodeRelease(nextState)

  await appendAudit({
    actorId: String(gate.user.created),
    actorUsername: gate.user.username,
    action: "code.release.published",
    target: "/code-release",
    detail: { version: saved.version },
  }).catch(() => undefined)

  return authJson({ release: saved }, 200)
}
