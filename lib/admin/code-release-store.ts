import { createHash, randomBytes } from "node:crypto"
import { createReadStream } from "node:fs"
import {
  mkdir,
  open,
  readFile,
  rename,
  stat,
  writeFile,
} from "node:fs/promises"
import path from "node:path"
import { Readable } from "node:stream"
import { readCodeBuildManifest } from "@/lib/orlon/code-build"
import { d1Mutate, d1Read, d1Ready } from "@/lib/server/d1"
import { NextResponse } from "next/server"

export type CodeArtifactInfo = {
  version?: string
  storageKey?: string
  filename: string
  size: number
  sha512: string
  url?: string
  updatedAt: number
}

export type CodeReleaseState = {
  version: string | null
  releaseNotes?: string
  publishedAt: string
  windows?: CodeArtifactInfo
  linux?: CodeArtifactInfo
}

const KEY = "orlon_code_release"

let releaseWriteTail: Promise<unknown> = Promise.resolve()
function exclusiveReleaseWrite<T>(work: () => Promise<T>): Promise<T> {
  const run = releaseWriteTail.then(work, work)
  releaseWriteTail = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

export function releaseStorageDir(): string {
  return (
    process.env.ORLON_CODE_RELEASE_DIR ||
    path.join(process.cwd(), ".data", "orlon-code-releases")
  )
}

function stateFilePath(): string {
  const dir =
    process.env.ORLON_ADMIN_DATA_DIR || path.join(process.cwd(), ".data")
  return path.join(dir, "orlon-code-release.json")
}

export async function sha512Base64(buffer: Buffer): Promise<string> {
  return createHash("sha512").update(buffer).digest("base64")
}

type R2ObjectLike = {
  body: ReadableStream<Uint8Array>
  size: number
  httpEtag?: string
}

export type R2UploadedPartLike = {
  partNumber: number
  etag: string
}

export type R2MultipartUploadLike = {
  uploadId: string
  key: string
  uploadPart: (
    partNumber: number,
    value: ArrayBuffer | Uint8Array
  ) => Promise<R2UploadedPartLike>
  complete: (parts: R2UploadedPartLike[]) => Promise<unknown>
  abort: () => Promise<void>
}

type R2BucketLike = {
  get: (
    key: string,
    options?: { range?: { offset: number; length: number } }
  ) => Promise<R2ObjectLike | null>
  head: (
    key: string
  ) => Promise<{ size: number; httpEtag?: string; uploaded?: Date } | null>
  put: (
    key: string,
    value: Uint8Array | ArrayBuffer,
    options?: { httpMetadata?: { contentType?: string } }
  ) => Promise<unknown>
  createMultipartUpload?: (
    key: string,
    options?: { httpMetadata?: { contentType?: string } }
  ) => Promise<R2MultipartUploadLike>
  resumeMultipartUpload?: (
    key: string,
    uploadId: string
  ) => R2MultipartUploadLike
}

export async function getDownloadsBucket(): Promise<R2BucketLike | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    const context = getCloudflareContext()
    const bucket = (context?.env as Record<string, unknown> | undefined)
      ?.orlon_code_downloads
    if (
      bucket &&
      typeof (bucket as R2BucketLike).get === "function" &&
      typeof (bucket as R2BucketLike).head === "function"
    ) {
      return bucket as R2BucketLike
    }
    return null
  } catch {
    return null
  }
}

export async function readR2Artifact(
  filename: string,
  range?: { offset: number; length: number }
) {
  const bucket = await getDownloadsBucket()
  if (!bucket) return null
  return bucket.get(filename, range ? { range } : undefined)
}

function parseByteRange(
  header: string | null,
  totalSize: number
): { start: number; end: number } | "invalid" | null {
  if (!header) return null
  const match = header.trim().match(/^bytes=(\d*)-(\d*)$/i)
  if (!match) return "invalid"
  const [, rawStart, rawEnd] = match
  if (!rawStart && !rawEnd) return "invalid"

  let start = 0
  let end = totalSize - 1

  if (!rawStart && rawEnd) {
    const suffix = Number(rawEnd)
    if (!Number.isFinite(suffix) || suffix <= 0) return "invalid"
    start = Math.max(0, totalSize - suffix)
  } else {
    start = Number(rawStart)
    if (rawEnd) end = Math.min(totalSize - 1, Number(rawEnd))
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return "invalid"
  }
  return { start, end }
}

/**
 * Serves a desktop installer binary with 302 CDN redirect, HTTP Range (206),
 * Accept-Ranges, Content-Length, and Content-Encoding: identity.
 */
export async function serveCodeArtifact(
  request: Request,
  options: {
    filename: string
    storageKey?: string
    mime: string
    remoteUrl?: string | null
    headOnly?: boolean
  }
): Promise<Response> {
  if (options.remoteUrl) {
    try {
      const parsedUrl = new URL(options.remoteUrl)
      if (parsedUrl.protocol === "https:") {
        return NextResponse.redirect(parsedUrl.toString(), 302)
      }
    } catch {
      /* ignore malformed remoteUrl */
    }
  }

  const publicBase = process.env.ORLON_CODE_PUBLIC_BASE_URL?.trim().replace(
    /\/+$/,
    ""
  )

  const baseHeaders = (size: number, etag?: string): HeadersInit => ({
    "Content-Type": options.mime,
    "Accept-Ranges": "bytes",
    "Content-Encoding": "identity",
    "Content-Disposition": `attachment; filename="${options.filename}"`,
    ...(etag ? { ETag: etag } : {}),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Length": String(size),
  })

  const artifactKey = options.storageKey ?? options.filename
  const bucket = await getDownloadsBucket()
  if (bucket) {
    const head = await bucket.head(artifactKey)
    if (head) {
      if (publicBase && /^https:\/\//i.test(publicBase)) {
        const tag = head.httpEtag
          ? `?v=${encodeURIComponent(head.httpEtag.replace(/"/g, ""))}`
          : ""
        return NextResponse.redirect(`${publicBase}/${artifactKey}${tag}`, 302)
      }
      const parsed = parseByteRange(request.headers.get("range"), head.size)
      if (parsed === "invalid") {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${head.size}` },
        })
      }
      if (options.headOnly) {
        return new NextResponse(null, {
          status: parsed ? 206 : 200,
          headers: {
            ...baseHeaders(
              parsed ? parsed.end - parsed.start + 1 : head.size,
              head.httpEtag
            ),
            ...(parsed
              ? {
                  "Content-Range": `bytes ${parsed.start}-${parsed.end}/${head.size}`,
                }
              : {}),
          },
        })
      }

      const obj = await bucket.get(
        artifactKey,
        parsed
          ? {
              range: {
                offset: parsed.start,
                length: parsed.end - parsed.start + 1,
              },
            }
          : undefined
      )
      if (obj) {
        const chunkLen = parsed ? parsed.end - parsed.start + 1 : head.size
        return new NextResponse(obj.body, {
          status: parsed ? 206 : 200,
          headers: {
            ...baseHeaders(chunkLen, obj.httpEtag),
            ...(parsed
              ? {
                  "Content-Range": `bytes ${parsed.start}-${parsed.end}/${head.size}`,
                }
              : {}),
          },
        })
      }
    }
  }

  const fullPath = await resolveArtifactFile(
    options.filename,
    options.storageKey
  )
  if (!fullPath) {
    return NextResponse.json(
      {
        error:
          "Installer binary is not available. Configure a public R2/CDN URL in Admin → Releases.",
      },
      { status: 404 }
    )
  }

  const info = await stat(/*turbopackIgnore: true*/ fullPath)
  const parsed = parseByteRange(request.headers.get("range"), info.size)
  if (parsed === "invalid") {
    return new NextResponse(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${info.size}` },
    })
  }

  const chunkLen = parsed ? parsed.end - parsed.start + 1 : info.size
  const headers: HeadersInit = {
    ...baseHeaders(chunkLen),
    ...(parsed
      ? { "Content-Range": `bytes ${parsed.start}-${parsed.end}/${info.size}` }
      : {}),
  }

  if (options.headOnly) {
    return new NextResponse(null, { status: parsed ? 206 : 200, headers })
  }

  const stream = Readable.toWeb(
    createReadStream(
      /*turbopackIgnore: true*/ fullPath,
      parsed ? { start: parsed.start, end: parsed.end } : undefined
    )
  ) as ReadableStream<Uint8Array>

  return new NextResponse(stream, {
    status: parsed ? 206 : 200,
    headers,
  })
}

async function readLocalBuild(
  distDir: string,
  filename: string,
  manifest: string
) {
  const info = await stat(path.join(distDir, filename)).catch(() => null)
  if (!info?.isFile()) return null

  const source = await readFile(path.join(distDir, manifest), "utf8").catch(
    () => ""
  )
  const metadata = readCodeBuildManifest(source, filename)
  const verified = metadata && metadata.size === info.size ? metadata : null

  return {
    version: verified?.version ?? null,
    artifact: {
      filename,
      size: info.size,
      sha512: "",
      ...verified,
      updatedAt: Math.floor(info.mtimeMs),
    },
  }
}

async function seedFromLocalDist(): Promise<CodeReleaseState | null> {
  const distDir = process.env.ORLON_CODE_DIST_DIR?.trim()
  if (!distDir) return null
  const [win, linux] = await Promise.all([
    readLocalBuild(distDir, "orlon-code-win-x64.exe", "latest.yml"),
    readLocalBuild(
      distDir,
      "orlon-code-linux-x86_64.AppImage",
      "latest-linux.yml"
    ),
  ])
  if (!win && !linux) return null
  const version =
    win && linux && win.version !== linux.version
      ? null
      : ((win ?? linux)?.version ?? null)

  return {
    version,
    publishedAt: new Date(
      Math.max(win?.artifact.updatedAt ?? 0, linux?.artifact.updatedAt ?? 0)
    ).toISOString(),
    windows: win?.artifact,
    linux: linux?.artifact,
  }
}

export async function readCodeRelease(): Promise<CodeReleaseState | null> {
  try {
    if (await d1Ready()) {
      const row = await d1Read<CodeReleaseState>(KEY)
      if (row?.value) return row.value
    }
  } catch {
    /* fall back to local file */
  }
  try {
    const raw = await readFile(stateFilePath(), "utf8")
    return JSON.parse(raw) as CodeReleaseState
  } catch {
    const localSeed = await seedFromLocalDist()
    if (localSeed) return localSeed
    const bucket = await getDownloadsBucket()
    if (bucket) {
      const [winHead, linuxHead] = await Promise.all([
        bucket.head("orlon-code-win-x64.exe").catch(() => null),
        bucket.head("orlon-code-linux-x86_64.AppImage").catch(() => null),
      ])
      if (winHead || linuxHead) {
        return {
          version: null,
          publishedAt: new Date(
            Math.max(
              winHead?.uploaded?.getTime() ?? 0,
              linuxHead?.uploaded?.getTime() ?? 0
            )
          ).toISOString(),
          ...(winHead
            ? {
                windows: {
                  filename: "orlon-code-win-x64.exe",
                  size: winHead.size,
                  sha512: "",
                  updatedAt: winHead.uploaded?.getTime() ?? Date.now(),
                },
              }
            : {}),
          ...(linuxHead
            ? {
                linux: {
                  filename: "orlon-code-linux-x86_64.AppImage",
                  size: linuxHead.size,
                  sha512: "",
                  updatedAt: linuxHead.uploaded?.getTime() ?? Date.now(),
                },
              }
            : {}),
        }
      }
    }
    return null
  }
}

export async function saveCodeRelease(
  next: CodeReleaseState
): Promise<CodeReleaseState> {
  const db = await d1Ready()
  if (db) {
    return await d1Mutate<CodeReleaseState, CodeReleaseState>(
      KEY,
      next,
      () => ({ value: next, result: next })
    )
  }
  return exclusiveReleaseWrite(async () => {
    const file = stateFilePath()
    await mkdir(path.dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`
    await writeFile(tmp, JSON.stringify(next, null, 2), "utf8")
    await rename(tmp, file)
    return next
  })
}

export async function writeReleaseArtifact(
  filename: string,
  data: Buffer
): Promise<{ size: number; sha512: string }> {
  const contentType = filename.endsWith(".exe")
    ? "application/vnd.microsoft.portable-executable"
    : "application/x-executable"
  const bucket = await getDownloadsBucket()
  if (bucket) {
    await bucket.put(filename, data, { httpMetadata: { contentType } })
    return {
      size: data.length,
      sha512: await sha512Base64(data),
    }
  }
  return exclusiveReleaseWrite(async () => {
    const dir = releaseStorageDir()
    const target = path.join(/*turbopackIgnore: true*/ dir, filename)
    await mkdir(path.dirname(target), { recursive: true })
    const tmp = `${target}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`
    await writeFile(tmp, data)
    await rename(tmp, target)
    return {
      size: data.length,
      sha512: await sha512Base64(data),
    }
  })
}

export async function resolveArtifactFile(
  filename: string,
  storageKey?: string
): Promise<string | null> {
  const envDist = process.env.ORLON_CODE_DIST_DIR?.trim()
  const candidates = storageKey
    ? [path.join(/*turbopackIgnore: true*/ releaseStorageDir(), storageKey)]
    : [
        path.join(/*turbopackIgnore: true*/ releaseStorageDir(), filename),
        ...(envDist
          ? [path.join(/*turbopackIgnore: true*/ envDist, filename)]
          : []),
      ]
  for (const candidate of candidates) {
    try {
      const info = await stat(/*turbopackIgnore: true*/ candidate)
      if (info.isFile()) return candidate
    } catch {
      /* continue */
    }
  }
  return null
}

/** Reads part of a stored installer, so its version can be checked without loading the whole file. */
export async function readUploadedArtifactBytes(
  key: string,
  offset: number,
  length: number
): Promise<Uint8Array> {
  const bucket = await getDownloadsBucket()
  if (bucket) {
    const object = await bucket.get(key, { range: { offset, length } })
    if (!object) throw new Error("The installer is not stored.")
    return new Uint8Array(await new Response(object.body).arrayBuffer())
  }

  const file = await open(
    path.join(/*turbopackIgnore: true*/ releaseStorageDir(), key)
  )
  try {
    const bytes = new Uint8Array(length)
    const { bytesRead } = await file.read(bytes, 0, length, offset)
    return bytes.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

export async function uploadedCodeArtifactSize(key: string) {
  const bucket = await getDownloadsBucket()
  if (bucket) return (await bucket.head(key))?.size

  const location = path.join(/*turbopackIgnore: true*/ releaseStorageDir(), key)
  return (await stat(location).catch(() => undefined))?.size
}

/** Hash the stored bytes using a stream; installers can exceed the worker's memory limit. */
export async function uploadedCodeArtifactSha512(key: string) {
  const hash = createHash("sha512")
  const bucket = await getDownloadsBucket()
  if (bucket) {
    const object = await bucket.get(key)
    if (!object) return undefined
    await object.body.pipeTo(
      new WritableStream<Uint8Array>({
        write(chunk) {
          hash.update(chunk)
        },
      })
    )
  } else {
    const location = path.join(/*turbopackIgnore: true*/ releaseStorageDir(), key)
    for await (const chunk of createReadStream(location)) hash.update(chunk)
  }
  return hash.digest("base64")
}

export function buildElectronManifestYaml(
  release: CodeReleaseState,
  artifact: CodeArtifactInfo,
  baseUrl: string
): string | null {
  if (!artifact.version || !artifact.sha512) return null

  let safeRemote: string | null = null
  if (artifact.url) {
    try {
      const parsed = new URL(artifact.url)
      if (parsed.protocol === "https:") safeRemote = parsed.toString()
    } catch {
      safeRemote = null
    }
  }
  const fileUrl =
    safeRemote ??
    `${baseUrl}/api/orlon/code-update/${artifact.filename}${artifact.storageKey ? `?sha512=${encodeURIComponent(artifact.sha512)}` : ""}`
  const yamlUrl = JSON.stringify(fileUrl)

  return [
    `version: ${artifact.version}`,
    `orlonArtifactVersion: ${artifact.version}`,
    `files:`,
    `  - url: ${yamlUrl}`,
    ...(artifact.sha512 ? [`    sha512: ${artifact.sha512}`] : []),
    `    size: ${artifact.size}`,
    `path: ${yamlUrl}`,
    ...(artifact.sha512 ? [`sha512: ${artifact.sha512}`] : []),
    `releaseDate: '${release.publishedAt}'`,
    ...(release.releaseNotes
      ? [`releaseNotes: ${JSON.stringify(release.releaseNotes)}`]
      : []),
    "",
  ].join("\n")
}
