import { randomUUID } from "node:crypto"
import { createWriteStream } from "node:fs"
import { mkdir, readdir, readFile, rename, rm, unlink, writeFile } from "node:fs/promises"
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
import { codeArtifactKey } from "@/lib/orlon/code-build"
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

const UPLOAD_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/

function localPartsDir(key: string, uploadId: string): string {
  return path.join(releaseStorageDir(), `${key}.${uploadId}.parts`)
}

function localPartPath(key: string, uploadId: string, partNumber: number): string {
  return path.join(localPartsDir(key, uploadId), `${String(partNumber).padStart(6, "0")}.part`)
}

async function assembleLocalParts(key: string, uploadId: string, target: string) {
  const dir = localPartsDir(key, uploadId)
  const names = (await readdir(dir))
    .filter((name) => /^\d+\.part$/.test(name))
    .sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10))
  if (names.length === 0) throw new Error("No uploaded parts found.")
  await mkdir(path.dirname(target), { recursive: true })
  const tmp = `${target}.${uploadId}.tmp`
  const writer = createWriteStream(tmp)
  try {
    for (const name of names) {
      const buf = await readFile(path.join(dir, name))
      if (!writer.write(buf)) {
        await new Promise<void>((resolve, reject) => {
          writer.once("drain", resolve)
          writer.once("error", reject)
        })
      }
    }
    await new Promise<void>((resolve, reject) => {
      writer.end((err?: Error | null) => (err ? reject(err) : resolve()))
    })
    await rename(tmp, target)
  } catch (err) {
    writer.destroy()
    await unlink(tmp).catch(() => undefined)
    throw err
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

export async function POST(request: NextRequest) {
  const denied = await authorize(request)
  if (denied) return denied

  const body = (await request.json().catch(() => null)) as {
    action?: "start" | "complete" | "abort"
    filename?: string
    sha512?: string
    uploadId?: string
    parts?: R2UploadedPartLike[]
  } | null

  const filename = String(body?.filename || "").trim()
  const contentType = ALLOWED_FILES[filename]
  const key = codeArtifactKey(filename, String(body?.sha512 ?? ""))
  if (!contentType || !key) {
    return authJson(
      { error: "Choose a supported installer and its build manifest." },
      400
    )
  }

  const bucket = await getDownloadsBucket()

  try {
    if (body?.action === "start") {
      if (bucket?.createMultipartUpload) {
        const upload = await bucket.createMultipartUpload(key, {
          httpMetadata: { contentType },
        })
        return authJson({ uploadId: upload.uploadId, filename }, 200)
      }
      const uploadId = randomUUID()
      await mkdir(localPartsDir(key, uploadId), { recursive: true })
      return authJson({ uploadId, filename }, 200)
    }

    const uploadId = String(body?.uploadId || "").trim()
    if (!uploadId || (!bucket?.resumeMultipartUpload && !UPLOAD_ID_RE.test(uploadId))) {
      return authJson({ error: "Invalid uploadId." }, 400)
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
      await assembleLocalParts(key, uploadId, target)
      return authJson({ ok: true }, 200)
    }

    if (body?.action === "abort") {
      if (bucket?.resumeMultipartUpload) {
        await bucket
          .resumeMultipartUpload(key, uploadId)
          .abort()
          .catch(() => undefined)
      } else {
        await rm(localPartsDir(key, uploadId), { recursive: true, force: true }).catch(() => undefined)
      }
      return authJson({ ok: true }, 200)
    }
  } catch (error) {
    return authJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "The upload couldn't be completed.",
      },
      500
    )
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

  const key = codeArtifactKey(filename, url.searchParams.get("sha512") ?? "")
  if (!ALLOWED_FILES[filename] || !key) {
    return authJson(
      { error: "Choose a supported installer and its build manifest." },
      400
    )
  }
  const bucket = await getDownloadsBucket()
  if (
    !uploadId ||
    (!bucket?.resumeMultipartUpload && !UPLOAD_ID_RE.test(uploadId)) ||
    !Number.isInteger(partNumber) ||
    partNumber < 1
  ) {
    return authJson({ error: "Invalid upload part parameters." }, 400)
  }

  const chunk = await request.arrayBuffer()
  if (chunk.byteLength === 0) {
    return authJson({ error: "Empty upload chunk." }, 400)
  }

  try {
    if (bucket?.resumeMultipartUpload) {
      const upload = bucket.resumeMultipartUpload(key, uploadId)
      const part = await upload.uploadPart(partNumber, chunk)
      return authJson({ partNumber: part.partNumber, etag: part.etag }, 200)
    }

    const partPath = localPartPath(key, uploadId, partNumber)
    await mkdir(path.dirname(partPath), { recursive: true })
    await writeFile(partPath, Buffer.from(chunk))
    return authJson({ partNumber, etag: `local-${partNumber}` }, 200)
  } catch (error) {
    return authJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not store upload chunk.",
      },
      500
    )
  }
}
