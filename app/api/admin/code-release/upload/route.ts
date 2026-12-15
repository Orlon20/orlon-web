import { randomUUID } from "node:crypto"
import { constants } from "node:fs"
import { copyFile, link, mkdir, open, unlink, writeFile } from "node:fs/promises"
import path from "node:path"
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
import { stagedCodeArtifactKey } from "@/lib/orlon/code-build"
import { NextRequest } from "next/server"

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
    sha512?: string
    uploadId?: string
    stagingId?: string
    parts?: R2UploadedPartLike[]
  } | null

  const filename = String(body?.filename || "").trim()
  const contentType = ALLOWED_FILES[filename]
  // Multipart completion writes the object before publish can verify it.
  // Each attempt gets its own key, even if two uploads claim the same digest.
  const stagingId = body?.action === "start" ? randomUUID() : body?.stagingId
  const key = stagedCodeArtifactKey(
    filename,
    String(body?.sha512 ?? ""),
    stagingId
  )
  if (!contentType || !key) {
    return authJson(
      { error: "Choose a supported installer and its build manifest." },
      400
    )
  }

  const bucket = await getDownloadsBucket()

  if (body?.action === "start") {
    if (bucket?.createMultipartUpload) {
      const upload = await bucket.createMultipartUpload(key, {
        httpMetadata: { contentType },
      })
      return authJson({ uploadId: upload.uploadId, stagingId, filename }, 200)
    }
    const uploadId = randomUUID()
    const temp = localTempPath(key, uploadId)
    await mkdir(path.dirname(temp), { recursive: true })
    await writeFile(temp, Buffer.alloc(0))
    return authJson({ uploadId, stagingId, filename }, 200)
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
      const upload = bucket.resumeMultipartUpload(key, uploadId)
      await upload.complete(parts)
      return authJson({ ok: true }, 200)
    }
    const target = path.join(/*turbopackIgnore: true*/ releaseStorageDir(), key)
    const temp = localTempPath(key, uploadId)
    // Publish a snapshot; an in-flight PUT may still hold the part file open.
    const snapshot = `${temp}.${randomUUID()}`
    try {
      await copyFile(temp, snapshot, constants.COPYFILE_EXCL)
      await link(snapshot, target)
      await unlink(temp)
    } finally {
      await unlink(snapshot).catch(() => undefined)
    }
    return authJson({ ok: true }, 200)
  }

  if (body?.action === "abort") {
    if (bucket?.resumeMultipartUpload) {
      await bucket
        .resumeMultipartUpload(key, uploadId)
        .abort()
        .catch(() => undefined)
    } else {
      await unlink(localTempPath(key, uploadId)).catch(() => undefined)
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

  const key = stagedCodeArtifactKey(
    filename,
    url.searchParams.get("sha512") ?? "",
    url.searchParams.get("stagingId")
  )
  if (!ALLOWED_FILES[filename] || !key) {
    return authJson(
      { error: "Choose a supported installer and its build manifest." },
      400
    )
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
    const upload = bucket.resumeMultipartUpload(key, uploadId)
    const part = await upload.uploadPart(partNumber, chunk)
    return authJson({ partNumber: part.partNumber, etag: part.etag }, 200)
  }

  const temp = await open(
    localTempPath(key, uploadId),
    constants.O_WRONLY | constants.O_APPEND
  )
  try {
    await temp.appendFile(Buffer.from(chunk))
  } finally {
    await temp.close()
  }
  return authJson({ partNumber, etag: `local-${partNumber}` }, 200)
}
