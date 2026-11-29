import { canUseAdminApi } from "@/lib/admin/access"
import { authJson, gateFailure } from "@/lib/admin/auth-response"
import {
  getDownloadsBucket,
  releaseStorageDir,
  type R2UploadedPartLike,
} from "@/lib/admin/code-release-store"
import { getAdminGate } from "@/lib/admin/identity"
import { sameOrigin } from "@/lib/admin/request"
import { isRecentAdminAuth } from "@/lib/admin/session-store"
import { NextRequest } from "next/server"
import { randomUUID } from "node:crypto"
import { appendFile, mkdir, rename, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

export const dynamic = "force-dynamic"

const ALLOWED_FILES: Record<string, string> = {
  "orlon-code-win-x64.exe": "application/vnd.microsoft.portable-executable",
  "orlon-code-linux-x86_64.AppImage": "application/x-executable",
}

async function authorize(request: NextRequest) {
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
  return null
}

function localTempPath(filename: string, uploadId: string): string {
  const safeId = uploadId.replace(/[^a-zA-Z0-9_-]/g, "")
  return path.join(releaseStorageDir(), `${filename}.${safeId}.part`)
}

export async function POST(request: NextRequest) {
  const denied = await authorize(request)
  if (denied) return denied

  const body = (await request.json().catch(() => null)) as {
    action?: "start" | "complete" | "abort"
    filename?: string
    uploadId?: string
    parts?: R2UploadedPartLike[]
  } | null

  const filename = String(body?.filename || "").trim()
  const contentType = ALLOWED_FILES[filename]
  if (!contentType) {
    return authJson({ error: "Unsupported artifact filename." }, 400)
  }

  const bucket = await getDownloadsBucket()

  if (body?.action === "start") {
    if (bucket?.createMultipartUpload) {
      const upload = await bucket.createMultipartUpload(filename, {
        httpMetadata: { contentType },
      })
      return authJson({ uploadId: upload.uploadId, filename }, 200)
    }
    const uploadId = randomUUID()
    await mkdir(releaseStorageDir(), { recursive: true })
    await writeFile(localTempPath(filename, uploadId), Buffer.alloc(0))
    return authJson({ uploadId, filename }, 200)
  }

  const uploadId = String(body?.uploadId || "").trim()
  if (!uploadId) {
    return authJson({ error: "Missing uploadId." }, 400)
  }

  if (body?.action === "complete") {
    if (bucket?.resumeMultipartUpload) {
      const parts = Array.isArray(body.parts) ? body.parts : []
      if (parts.length === 0) {
        return authJson({ error: "No uploaded parts provided." }, 400)
      }
      const upload = bucket.resumeMultipartUpload(filename, uploadId)
      await upload.complete(parts)
      return authJson({ ok: true }, 200)
    }
    const target = path.join(/*turbopackIgnore: true*/ releaseStorageDir(), filename)
    await rename(localTempPath(filename, uploadId), target)
    return authJson({ ok: true }, 200)
  }

  if (body?.action === "abort") {
    if (bucket?.resumeMultipartUpload) {
      await bucket.resumeMultipartUpload(filename, uploadId).abort().catch(() => undefined)
    } else {
      await unlink(localTempPath(filename, uploadId)).catch(() => undefined)
    }
    return authJson({ ok: true }, 200)
  }

  return authJson({ error: "Invalid upload action." }, 400)
}

export async function PUT(request: NextRequest) {
  const denied = await authorize(request)
  if (denied) return denied

  const url = new URL(request.url)
  const filename = String(url.searchParams.get("filename") || "").trim()
  const uploadId = String(url.searchParams.get("uploadId") || "").trim()
  const partNumber = Number(url.searchParams.get("partNumber") || "0")

  if (!ALLOWED_FILES[filename]) {
    return authJson({ error: "Unsupported artifact filename." }, 400)
  }
  if (!uploadId || !Number.isInteger(partNumber) || partNumber < 1) {
    return authJson({ error: "Invalid upload part parameters." }, 400)
  }

  const chunk = await request.arrayBuffer()
  if (chunk.byteLength === 0) {
    return authJson({ error: "Empty upload chunk." }, 400)
  }

  const bucket = await getDownloadsBucket()
  if (bucket?.resumeMultipartUpload) {
    const upload = bucket.resumeMultipartUpload(filename, uploadId)
    const part = await upload.uploadPart(partNumber, chunk)
    return authJson({ partNumber: part.partNumber, etag: part.etag }, 200)
  }

  await appendFile(localTempPath(filename, uploadId), Buffer.from(chunk))
  return authJson({ partNumber, etag: `local-${partNumber}` }, 200)
}
