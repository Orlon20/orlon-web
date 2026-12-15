import { canUseAdminApi } from "@/lib/admin/access"
import { authJson, gateFailure } from "@/lib/admin/auth-response"
import {
  readCodeRelease,
  readUploadedArtifactBytes,
  saveCodeRelease,
  sha512Base64,
  uploadedCodeArtifactSha512,
  uploadedCodeArtifactSize,
  writeReleaseArtifact,
  type CodeArtifactInfo,
  type CodeReleaseState,
} from "@/lib/admin/code-release-store"
import { getAdminGate } from "@/lib/admin/identity"
import { sameOrigin } from "@/lib/admin/request"
import { isRecentAdminAuth } from "@/lib/admin/session-store"
import { appendAudit } from "@/lib/admin/store"
import {
  codeArtifactKey,
  codeInstallerNames,
  readCodeBuildManifest,
  RELEASE_VERSION_RE,
  stagedCodeArtifactKey,
} from "@/lib/orlon/code-build"
import { readInstallerVersion } from "@/lib/orlon/installer-version"
import { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

/** A plain https URL with no whitespace or control characters (it is written into the update YAML feed). */
function isSafeHttpsUrl(value: string) {
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f"'`]/.test(value)) return false
  try {
    return new URL(value).protocol === "https:"
  } catch {
    return false
  }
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

  const existing = await readCodeRelease()
  const form = request.headers
    .get("content-type")
    ?.includes("multipart/form-data")
    ? await request.formData().catch(() => null)
    : undefined
  const body = form ? null : await request.json().catch(() => null)
  const requestedVersion = String(
    form?.get("version") ?? body?.version ?? ""
  ).trim()
  const releaseNotes = String(
    form?.get("releaseNotes") ?? body?.releaseNotes ?? ""
  )
    .trim()
    .slice(0, 2000)
  // Notes only change when the request sends them; publishing a build alone keeps the existing notes.
  const notesProvided = form
    ? form.has("releaseNotes")
    : Boolean(body && typeof body === "object" && "releaseNotes" in body)
  if (requestedVersion && !RELEASE_VERSION_RE.test(requestedVersion)) {
    return authJson(
      {
        error:
          "Enter a valid version like 1.0.1, or leave it blank to use the build's own.",
      },
      400
    )
  }
  const builds: Partial<
    Record<keyof typeof codeInstallerNames, CodeArtifactInfo>
  > = {}
  const files = new Map<string, Buffer>()
  const publishedAt = new Date().toISOString()

  for (const platform of ["windows", "linux"] as const) {
    const filename = codeInstallerNames[platform]
    const upload = body?.[`${platform}Uploaded`]
    const file = form?.get(`${platform}File`)
    const url = String(
      form?.get(`${platform}Url`) ?? body?.[`${platform}Url`] ?? ""
    ).trim()
    const manifest = String(
      form?.get(`${platform}Manifest`) ??
        upload?.manifest ??
        body?.[`${platform}Manifest`] ??
        ""
    )
    const buffer =
      file instanceof File && file.size
        ? Buffer.from(await file.arrayBuffer())
        : undefined
    if (!upload && !buffer && !url) continue
    if (url && (upload || buffer)) {
      return authJson(
        {
          error: `Choose either an uploaded ${platform} installer or a hosted URL, not both.`,
        },
        400
      )
    }
    if (url && !isSafeHttpsUrl(url)) {
      return authJson(
        { error: `The ${platform} installer URL must be a valid https:// address.` },
        400
      )
    }

    // The manifest is optional for a stored file: its version is read from the
    // installer itself below. Only a build hosted elsewhere relies on one.
    const manifestBuild = manifest
      ? readCodeBuildManifest(manifest, filename)
      : null
    const uploadBuild =
      upload &&
      Number.isSafeInteger(upload.size) &&
      upload.size > 0 &&
      typeof upload.sha512 === "string" &&
      /^[A-Za-z0-9+/]{86}==$/.test(upload.sha512)
        ? { size: upload.size, sha512: upload.sha512 }
        : null
    const bufferBuild =
      buffer && !manifestBuild && !uploadBuild
        ? { size: buffer.length, sha512: await sha512Base64(buffer) }
        : null
    const build = manifestBuild ?? uploadBuild ?? bufferBuild
    if (
      !build ||
      (buffer &&
        (buffer.length !== build.size ||
          (await sha512Base64(buffer)) !== build.sha512)) ||
      (upload && (upload.size !== build.size || upload.sha512 !== build.sha512))
    ) {
      return authJson(
        {
          error: `The ${platform} installer must match its build manifest.`,
        },
        400
      )
    }

    // Accept installers staged by the previous admin client, too.
    const storageKey =
      upload?.stagingId === undefined
        ? codeArtifactKey(filename, build.sha512)
        : stagedCodeArtifactKey(filename, build.sha512, upload.stagingId)
    if (!storageKey) {
      return authJson(
        { error: `Upload the ${platform} installer again before publishing.` },
        400
      )
    }
    if (upload && (await uploadedCodeArtifactSize(storageKey)) !== build.size) {
      return authJson(
        {
          error: `Finish uploading the ${platform} installer before publishing.`,
        },
        400
      )
    }
    if (upload && (await uploadedCodeArtifactSha512(storageKey)) !== build.sha512) {
      return authJson(
        {
          error: `The uploaded ${platform} installer is corrupted (checksum mismatch). Upload it again.`,
        },
        400
      )
    }

    // Installed apps compare the feed with the version compiled into them, so
    // a release labelled anything else would update to itself forever.
    const version = url
      ? (manifestBuild?.version ?? null)
      : await readInstallerVersion(platform, async (offset, length) =>
          buffer
            ? new Uint8Array(buffer.subarray(offset, offset + length))
            : readUploadedArtifactBytes(storageKey, offset, length)
        )
    if (!version) {
      return authJson(
        { error: `The ${platform} installer has no readable version.` },
        400
      )
    }
    const claimed = [requestedVersion, manifestBuild?.version].find(
      (value) => value && value !== version
    )
    if (claimed) {
      return authJson(
        {
          error: `The ${platform} installer is version ${version}, not ${claimed}. Rebuild it as ${claimed}, or publish it as ${version}.`,
        },
        400
      )
    }

    builds[platform] = {
      ...build,
      version,
      filename,
      ...(url ? { url } : { storageKey }),
      updatedAt: Date.now(),
    }
    if (buffer) files.set(storageKey, buffer)
  }

  if (
    builds.windows &&
    builds.linux &&
    builds.windows.version !== builds.linux.version
  ) {
    return authJson(
      {
        error:
          "Windows and Linux builds in the same release must share a version.",
      },
      400
    )
  }

  const buildVersion = builds.windows?.version ?? builds.linux?.version
  if (
    requestedVersion &&
    !buildVersion &&
    requestedVersion !== existing?.version
  ) {
    return authJson(
      {
        error: "Upload a build and its manifest to change the release version.",
      },
      400
    )
  }
  if (!buildVersion && !existing?.version) {
    return authJson(
      { error: "Upload at least one build and its manifest." },
      400
    )
  }

  for (const [key, file] of files) await writeReleaseArtifact(key, file)

  const nextState: CodeReleaseState = {
    version: buildVersion ?? existing?.version ?? null,
    ...(notesProvided
      ? releaseNotes
        ? { releaseNotes }
        : {}
      : existing?.releaseNotes
        ? { releaseNotes: existing.releaseNotes }
        : {}),
    publishedAt,
    windows: builds.windows ?? existing?.windows,
    linux: builds.linux ?? existing?.linux,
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
