"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import { Chip, PageHead, Panel, SectionLocked } from "@/app/admin/admin-ui"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { adminFetch } from "@/lib/admin/client"
import type { CodeReleaseState } from "@/lib/admin/code-release-store"
import {
  codeInstallerNames,
  readCodeBuildManifest,
} from "@/lib/orlon/code-build"
import { cn } from "@/lib/utils"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  CircleAlert,
  CircleCheck,
  FileUp,
  Loader2,
  Upload,
  X,
} from "lucide-react"
import { useRef, useState } from "react"

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return "—"
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const CHUNK_SIZE = 16 * 1024 * 1024

async function sha512Base64Browser(file: File): Promise<string> {
  const buf = await file.arrayBuffer()
  const digest = await crypto.subtle.digest("SHA-512", buf)
  const bytes = new Uint8Array(digest)
  let binary = ""
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

async function uploadArtifactChunked(
  file: File,
  filename: string,
  sha512: string,
  onProgress: (pct: number) => void
): Promise<void> {
  const { uploadId } = await adminFetch<{ uploadId: string }>(
    "/code-release/upload",
    {
      method: "POST",
      body: { action: "start", filename, sha512 },
    }
  )

  const parts: { partNumber: number; etag: string }[] = []
  const totalParts = Math.max(1, Math.ceil(file.size / CHUNK_SIZE))

  try {
    for (let i = 0; i < totalParts; i++) {
      const start = i * CHUNK_SIZE
      const end = Math.min(file.size, start + CHUNK_SIZE)
      const slice = file.slice(start, end)
      const partNumber = i + 1
      const part = await adminFetch<{ partNumber: number; etag: string }>(
        `/code-release/upload?filename=${encodeURIComponent(filename)}&sha512=${encodeURIComponent(sha512)}&uploadId=${encodeURIComponent(uploadId)}&partNumber=${partNumber}`,
        {
          method: "PUT",
          body: slice,
        }
      )
      parts.push(part)
      onProgress(Math.round(((i + 1) / totalParts) * 100))
    }

    await adminFetch("/code-release/upload", {
      method: "POST",
      body: { action: "complete", filename, sha512, uploadId, parts },
    })
  } catch (err) {
    await adminFetch("/code-release/upload", {
      method: "POST",
      body: { action: "abort", filename, sha512, uploadId },
    }).catch(() => undefined)
    throw err
  }
}

type Platform = "windows" | "linux"

const PLATFORMS: Record<
  Platform,
  { label: string; accept: string; extension: string; filename: string }
> = {
  windows: {
    label: "Windows",
    accept: ".exe",
    extension: ".exe",
    filename: codeInstallerNames.windows,
  },
  linux: {
    label: "Linux",
    accept: ".AppImage,.appimage",
    extension: ".AppImage",
    filename: codeInstallerNames.linux,
  },
}

/** Upload progress across every file in one push, so the bar fills once rather than once per file. */
type Progress = { label: string; percent: number }

export default function DesktopBuildsPage() {
  const { can } = useAdminPermissions()
  const canView = can("models.view")
  const canManage = can("models.manage")
  const queryClient = useQueryClient()
  const releaseQuery = useQuery<{ release: CodeReleaseState | null }>({
    queryKey: ["admin", "code-release"],
    queryFn: () =>
      adminFetch<{ release: CodeReleaseState | null }>("/code-release"),
    enabled: canView,
  })

  const [manifests, setManifests] = useState<Record<Platform, File | null>>({
    windows: null,
    linux: null,
  })
  const [releaseNotes, setReleaseNotes] = useState("")
  const [files, setFiles] = useState<Record<Platform, File | null>>({
    windows: null,
    linux: null,
  })
  const [progress, setProgress] = useState<Progress | null>(null)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    null
  )

  if (!canView) {
    return (
      <SectionLocked
        title="Desktop builds"
        detail="Publishing Orlon Code updates needs access to models."
      />
    )
  }

  const current = releaseQuery.data?.release
  const pushing = progress !== null
  const chosen = (Object.keys(files) as Platform[]).filter(
    (platform) => files[platform]
  )

  const push = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canManage || pushing) return
    setStatus(null)
    setProgress({ label: "Checking build manifests", percent: 0 })
    try {
      const uploaded: Partial<
        Record<Platform, { size: number; sha512: string; manifest: string }>
      > = {}
      const versions = new Set<string>()
      for (const platform of chosen) {
        const file = files[platform]
        const manifest = await manifests[platform]?.text()
        const build =
          manifest &&
          readCodeBuildManifest(manifest, PLATFORMS[platform].filename)
        if (
          !file ||
          !manifest ||
          !build ||
          build.size !== file.size ||
          build.sha512 !== (await sha512Base64Browser(file))
        ) {
          throw new Error(
            `Choose the matching build manifest for ${PLATFORMS[platform].label}.`
          )
        }
        versions.add(build.version)
        uploaded[platform] = {
          size: build.size,
          sha512: build.sha512,
          manifest,
        }
      }

      if (versions.size > 1) throw new Error("The builds must share a version.")

      for (const [index, platform] of chosen.entries()) {
        const file = files[platform]
        const metadata = uploaded[platform]
        if (!file || !metadata) continue
        await uploadArtifactChunked(
          file,
          PLATFORMS[platform].filename,
          metadata.sha512,
          (pct) =>
            setProgress({
              label: `Uploading ${PLATFORMS[platform].label}`,
              percent: Math.round(
                ((index + pct / 100) / Math.max(1, chosen.length)) * 90
              ),
            })
        )
      }

      setProgress({ label: "Publishing", percent: 95 })
      const data = await adminFetch<{ release?: CodeReleaseState }>(
        "/code-release",
        {
          method: "POST",
          body: {
            ...(releaseNotes.trim()
              ? { releaseNotes: releaseNotes.trim() }
              : {}),
            ...(uploaded.windows ? { windowsUploaded: uploaded.windows } : {}),
            ...(uploaded.linux ? { linuxUploaded: uploaded.linux } : {}),
          },
        }
      )
      setFiles({ windows: null, linux: null })
      setManifests({ windows: null, linux: null })
      setReleaseNotes("")
      await queryClient.invalidateQueries({
        queryKey: ["admin", "code-release"],
      })
      setStatus({
        ok: true,
        text: `Orlon Code ${data?.release?.version} is live. Installed apps will pick it up on their next check.`,
      })
    } catch (error) {
      setStatus({
        ok: false,
        text:
          error instanceof Error
            ? error.message
            : "The upload failed. Check the connection and try again.",
      })
    } finally {
      setProgress(null)
    }
  }

  return (
    <div className="space-y-4">
      <PageHead
        title="Desktop builds"
        description="Upload a Windows or Linux build of Orlon Code. Installed apps update themselves from it."
      >
        {current?.version ? (
          <Chip tone="success">Live {current.version}</Chip>
        ) : (
          <Chip>No release yet</Chip>
        )}
      </PageHead>

      <Panel
        flush
        title="Live release"
        hint="What installed apps download right now."
      >
        <dl className="grid gap-px sm:grid-cols-3">
          <LiveStat label="Version" value={current?.version ?? "—"} mono />
          <LiveStat
            label="Windows build"
            value={formatBytes(current?.windows?.size)}
          />
          <LiveStat
            label="Linux build"
            value={formatBytes(current?.linux?.size)}
          />
        </dl>
        <p className="text-muted-foreground border-border/50 border-t px-4 py-3 text-xs sm:px-5">
          Update feeds{" "}
          <code className="text-foreground/80 font-mono">
            /api/orlon/code-update/latest.yml
          </code>{" "}
          and{" "}
          <code className="text-foreground/80 font-mono">
            /api/orlon/code-update/latest-linux.yml
          </code>
        </p>
      </Panel>

      <Panel
        flush
        title="Publish an update"
        hint="Add a build and its matching manifest for each platform you want to update."
      >
        <form onSubmit={push} className="space-y-4 p-4 sm:p-5">
          <label className="space-y-1.5">
            <span className="text-muted-foreground block text-xs font-medium">
              Release notes
            </span>
            <Textarea
              value={releaseNotes}
              onChange={(event) => setReleaseNotes(event.target.value)}
              placeholder="Faster workspace indexing and fixes for long sessions"
              disabled={!canManage || pushing}
              rows={2}
              className="min-h-9 resize-none text-[13px]"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            {(Object.keys(PLATFORMS) as Platform[]).map((platform) => (
              <div key={platform} className="space-y-2">
                <BuildDrop
                  platform={platform}
                  file={files[platform]}
                  disabled={!canManage || pushing}
                  onFile={(file) =>
                    setFiles((value) => ({ ...value, [platform]: file }))
                  }
                />
                <label className="block space-y-1 text-xs">
                  <span className="text-muted-foreground">
                    {platform === "windows"
                      ? "Windows manifest (latest.yml)"
                      : "Linux manifest (latest-linux.yml)"}
                  </span>
                  <Input
                    key={manifests[platform] ? "chosen" : "empty"}
                    type="file"
                    accept=".yml,.yaml"
                    disabled={!canManage || pushing}
                    onChange={(event) =>
                      setManifests((value) => ({
                        ...value,
                        [platform]: event.target.files?.[0] ?? null,
                      }))
                    }
                  />
                  {manifests[platform] && (
                    <span className="block truncate">
                      {manifests[platform]?.name}
                    </span>
                  )}
                </label>
              </div>
            ))}
          </div>

          {progress && (
            <div className="space-y-1.5" role="status">
              <div className="text-muted-foreground flex items-center justify-between text-xs">
                <span>{progress.label}</span>
                <span className="tabular-nums">{progress.percent}%</span>
              </div>
              <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                <div
                  className="bg-foreground h-full rounded-full transition-[width] duration-300 ease-out"
                  style={{ width: `${Math.max(4, progress.percent)}%` }}
                />
              </div>
            </div>
          )}

          {status && (
            <p
              role={status.ok ? "status" : "alert"}
              className={cn(
                "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-5",
                status.ok
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              )}
            >
              {status.ok ? (
                <CircleCheck
                  className="mt-0.5 size-3.5 shrink-0"
                  strokeWidth={1.8}
                />
              ) : (
                <CircleAlert
                  className="mt-0.5 size-3.5 shrink-0"
                  strokeWidth={1.8}
                />
              )}
              {status.text}
            </p>
          )}

          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground text-xs">
              {!canManage
                ? "Publishing needs permission to manage models."
                : chosen.length
                  ? "The selected manifests determine the release version."
                  : "With no new builds, publishing updates the release notes."}
            </p>
            <Button
              type="submit"
              size="sm"
              disabled={
                !canManage ||
                pushing ||
                chosen.some((platform) => !manifests[platform])
              }
              className="h-9 rounded-full px-4"
            >
              {pushing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" strokeWidth={2} />
              )}
              {pushing ? "Publishing" : "Publish update"}
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  )
}

function LiveStat({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="px-4 py-3.5 sm:px-5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd
        className={cn(
          "mt-1 text-[15px] font-medium tabular-nums",
          mono && "font-mono"
        )}
      >
        {value}
      </dd>
    </div>
  )
}

/** A drop zone for one platform's build: drag the file in, or click to browse. */
function BuildDrop({
  platform,
  file,
  disabled,
  onFile,
}: {
  platform: Platform
  file: File | null
  disabled: boolean
  onFile: (file: File | null) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [wrongType, setWrongType] = useState(false)
  const meta = PLATFORMS[platform]

  const take = (next: File | undefined) => {
    if (!next) return
    const fits = next.name.toLowerCase().endsWith(meta.extension.toLowerCase())
    setWrongType(!fits)
    if (fits) onFile(next)
  }

  return (
    <div
      onDragOver={(event) => {
        if (disabled) return
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        if (!disabled) take(event.dataTransfer.files?.[0])
      }}
      className={cn(
        "relative flex min-h-28 flex-col justify-between gap-3 rounded-xl border border-dashed p-3.5 transition-colors duration-(--duration-hover)",
        file
          ? "border-border/70 bg-muted/35 border-solid"
          : "border-border/80 bg-background/40",
        over && "border-foreground/50 bg-accent/60",
        disabled && "opacity-60"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium">{meta.label}</span>
        <span className="text-muted-foreground font-mono text-[11px]">
          {meta.extension}
        </span>
      </div>

      {file ? (
        <div className="flex items-center gap-2.5">
          <span className="bg-foreground text-background grid size-8 shrink-0 place-items-center rounded-lg">
            <FileUp className="size-4" strokeWidth={1.8} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px]">{file.name}</span>
            <span className="text-muted-foreground block text-xs tabular-nums">
              {formatBytes(file.size)}
            </span>
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onFile(null)
              if (input.current) input.current.value = ""
            }}
            aria-label={`Remove the ${meta.label} build`}
            className="text-muted-foreground hover:text-foreground hover:bg-accent grid size-7 shrink-0 place-items-center rounded-md transition-colors"
          >
            <X className="size-3.5" strokeWidth={2} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
          className="text-muted-foreground hover:text-foreground flex items-center gap-2 text-left text-xs transition-colors disabled:pointer-events-none"
        >
          <FileUp className="size-4 shrink-0" strokeWidth={1.8} />
          <span>
            Drop the {meta.extension} here or{" "}
            <span className="text-foreground underline underline-offset-2">
              browse
            </span>
          </span>
        </button>
      )}

      {wrongType && !file && (
        <p className="text-destructive text-xs">
          That isn’t a {meta.extension} file.
        </p>
      )}

      <input
        ref={input}
        type="file"
        accept={meta.accept}
        disabled={disabled}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => take(event.target.files?.[0])}
      />
    </div>
  )
}
