"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import {
  AdminEmpty,
  AdminQueryError,
  AdminSkeleton,
} from "@/app/admin/admin-state"
import {
  AdminModelIcon,
  AdminSelect,
  Chip,
  PageHead,
  Panel,
  SectionLocked,
} from "@/app/admin/admin-ui"
import { useAdminAction, useAdminCodeModels } from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { adminFetch } from "@/lib/admin/client"
import type { CodeReleaseState } from "@/lib/admin/code-release-store"
import type { AdminCodeModel, AdminCodeModels } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Cpu, Loader2, Search, Upload, X } from "lucide-react"
import { useMemo, useRef, useState } from "react"

type Tier = "free" | "go" | "plus" | "pro" | "off"
const TIERS: Tier[] = ["free", "go", "plus", "pro", "off"]
const TIER_LABEL: Record<Tier, string> = {
  off: "Off",
  free: "Free",
  go: "Go",
  plus: "Plus",
  pro: "Pro",
}

type Filter = "all" | Tier | "unavailable"

function moneyPerMillion(value: number | undefined) {
  if (!Number.isFinite(value)) return "—"
  return `$${((value as number) * 1_000_000).toFixed(2)}`
}

const MIN_WEIGHT = 0.1
const MAX_WEIGHT = 500
const SLIDER_MAX = 1000

function clampWeight(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.round(Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, value)) * 100) / 100
}

function weightToSlider(weight: number): number {
  const w = clampWeight(weight)
  const ratio = Math.log(w / MIN_WEIGHT) / Math.log(MAX_WEIGHT / MIN_WEIGHT)
  return Math.round(ratio * SLIDER_MAX)
}

function sliderToWeight(pos: number): number {
  const t = Math.min(1, Math.max(0, pos / SLIDER_MAX))
  const raw = MIN_WEIGHT * Math.pow(MAX_WEIGHT / MIN_WEIGHT, t)
  return clampWeight(raw < 10 ? Math.round(raw * 10) / 10 : Math.round(raw))
}

function formatWeight(weight: number): string {
  const w = clampWeight(weight)
  return `${Number.isInteger(w) ? w : Number(w.toFixed(2))}×`
}

function estimatedChargeLabel(model: AdminCodeModel, weight: number): string {
  if (model.unlimited) return "Est. $0 (Unlimited)"
  const w = clampWeight(weight)
  if (!model.in && !model.out) return `Free × ${formatWeight(w)}`
  return `Est. ${moneyPerMillion(
    model.in !== undefined ? model.in * w : undefined
  )} / ${moneyPerMillion(model.out !== undefined ? model.out * w : undefined)}`
}

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return "—"
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function nextPatchVersion(current?: string | null) {
  if (!current) return "1.0.0"
  const m = current.match(/^(\d+)\.(\d+)\.(\d+)/)
  if (!m) return "1.0.1"
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`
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
  onProgress: (pct: number) => void
): Promise<{ size: number; sha512: string }> {
  const { uploadId } = await adminFetch<{ uploadId: string }>(
    "/code-release/upload",
    {
      method: "POST",
      body: { action: "start", filename },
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
        `/code-release/upload?filename=${encodeURIComponent(filename)}&uploadId=${encodeURIComponent(uploadId)}&partNumber=${partNumber}`,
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
      body: { action: "complete", filename, uploadId, parts },
    })

    const sha512 = await sha512Base64Browser(file)
    return { size: file.size, sha512 }
  } catch (err) {
    await adminFetch("/code-release/upload", {
      method: "POST",
      body: { action: "abort", filename, uploadId },
    }).catch(() => undefined)
    throw err
  }
}

function CodeUpdatePusher({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const releaseQuery = useQuery<{ release: CodeReleaseState | null }>({
    queryKey: ["admin", "code-release"],
    queryFn: () => adminFetch<{ release: CodeReleaseState | null }>("/code-release"),
  })

  const [version, setVersion] = useState("")
  const [releaseNotes, setReleaseNotes] = useState("")
  const [windowsFile, setWindowsFile] = useState<File | null>(null)
  const [linuxFile, setLinuxFile] = useState<File | null>(null)
  const winInputRef = useRef<HTMLInputElement>(null)
  const linuxInputRef = useRef<HTMLInputElement>(null)
  const [pushing, setPushing] = useState(false)
  const [progressLabel, setProgressLabel] = useState("")
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)

  const current = releaseQuery.data?.release
  const autoVersion = nextPatchVersion(current?.version)

  const handlePush = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canManage || pushing) return
    const nextVersion = version.trim() || autoVersion
    setPushing(true)
    setProgressLabel("Starting...")
    setStatus(null)
    try {
      let windowsUploaded: { size: number; sha512: string } | undefined
      let linuxUploaded: { size: number; sha512: string } | undefined

      if (windowsFile) {
        setProgressLabel("Uploading Windows 0%")
        windowsUploaded = await uploadArtifactChunked(
          windowsFile,
          "orlon-code-win-x64.exe",
          (pct) => setProgressLabel(`Uploading Windows ${pct}%`)
        )
      }

      if (linuxFile) {
        setProgressLabel("Uploading Linux 0%")
        linuxUploaded = await uploadArtifactChunked(
          linuxFile,
          "orlon-code-linux-x86_64.AppImage",
          (pct) => setProgressLabel(`Uploading Linux ${pct}%`)
        )
      }

      setProgressLabel("Publishing...")
      const data = await adminFetch<{ release?: CodeReleaseState }>(
        "/code-release",
        {
          method: "POST",
          body: {
            ...(version.trim() ? { version: version.trim() } : {}),
            ...(releaseNotes.trim()
              ? { releaseNotes: releaseNotes.trim() }
              : {}),
            ...(windowsUploaded ? { windowsUploaded } : {}),
            ...(linuxUploaded ? { linuxUploaded } : {}),
          },
        }
      )
      setWindowsFile(null)
      setLinuxFile(null)
      if (winInputRef.current) winInputRef.current.value = ""
      if (linuxInputRef.current) linuxInputRef.current.value = ""
      setVersion("")
      setReleaseNotes("")
      await queryClient.invalidateQueries({ queryKey: ["admin", "code-release"] })
      setStatus({
        ok: true,
        text: `Pushed Orlon Code v${data?.release?.version ?? nextVersion}. Desktop auto-updaters will now pull this release.`,
      })
    } catch (error) {
      setStatus({
        ok: false,
        text:
          error instanceof Error
            ? error.message
            : "Upload failed. Check connection and try again.",
      })
    } finally {
      setPushing(false)
      setProgressLabel("")
    }
  }

  return (
    <Panel
      title="Desktop update pusher"
      hint="Upload a new Windows .exe or Linux .AppImage to push an automatic update to Orlon Code users."
      action={
        current?.version ? (
          <Chip tone="success">Live v{current.version}</Chip>
        ) : undefined
      }
    >
      <form onSubmit={handlePush} className="space-y-3 p-3.5">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-muted-foreground block text-xs font-medium">
              Version (auto-bumps if blank)
            </label>
            <Input
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder={`Auto: ${autoVersion}`}
              disabled={!canManage || pushing}
              className="h-8 text-[12px]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-muted-foreground block text-xs font-medium">
              Release notes (optional)
            </label>
            <Input
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              placeholder="Bug fixes and faster workspace indexing"
              disabled={!canManage || pushing}
              className="h-8 text-[12px]"
            />
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="border-border/60 bg-background/50 space-y-1.5 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">Windows (.exe)</span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {formatBytes(current?.windows?.size)}
              </span>
            </div>
            <input
              ref={winInputRef}
              type="file"
              accept=".exe"
              disabled={!canManage || pushing}
              onChange={(e) => setWindowsFile(e.target.files?.[0] ?? null)}
              className="text-muted-foreground block w-full text-xs file:mr-2 file:rounded-md file:border-0 file:bg-accent file:px-2 file:py-1 file:text-xs file:font-medium file:text-foreground"
            />
          </div>

          <div className="border-border/60 bg-background/50 space-y-1.5 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">Linux (.AppImage)</span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {formatBytes(current?.linux?.size)}
              </span>
            </div>
            <input
              ref={linuxInputRef}
              type="file"
              accept=".AppImage,.appimage"
              disabled={!canManage || pushing}
              onChange={(e) => setLinuxFile(e.target.files?.[0] ?? null)}
              className="text-muted-foreground block w-full text-xs file:mr-2 file:rounded-md file:border-0 file:bg-accent file:px-2 file:py-1 file:text-xs file:font-medium file:text-foreground"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <p className="text-muted-foreground text-xs">
            Auto-update feeds:{" "}
            <code className="font-mono">/api/orlon/code-update/latest.yml</code>
            {" · "}
            <code className="font-mono">/api/orlon/code-update/latest-linux.yml</code>
          </p>
          <Button
            type="submit"
            size="sm"
            disabled={!canManage || pushing}
            className="h-8 rounded-full px-3.5 text-xs"
          >
            {pushing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Upload className="size-3.5" strokeWidth={2} />
            )}
            {pushing ? (progressLabel || "Publishing...") : "Push update"}
          </Button>
        </div>

        {status && (
          <p
            className={cn(
              "text-xs",
              status.ok ? "text-emerald-500" : "text-destructive"
            )}
          >
            {status.text}
          </p>
        )}
      </form>
    </Panel>
  )
}

export default function CodeModelsPage() {
  const { can } = useAdminPermissions()
  const canView = can("models.view")
  const canManage = can("models.manage")
  const queryClient = useQueryClient()
  const query = useAdminCodeModels(canView)
  const action = useAdminAction()
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [message, setMessage] = useState<string | null>(null)

  const models = useMemo(() => {
    const value = query.data
    if (!value) return []
    const needle = search.trim().toLowerCase()
    return value.models
      .filter((model) => {
        if (filter === "unavailable") return !model.eligible
        if (filter !== "all" && model.tier !== filter) return false
        if (!needle) return true
        return `${model.name} ${model.id} ${model.provider ?? ""}`
          .toLowerCase()
          .includes(needle)
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [query.data, filter, search])

  const counts = useMemo(() => {
    const value = query.data
    if (!value) return { live: 0, off: 0, unavailable: 0 }
    let live = 0
    let off = 0
    let unavailable = 0
    for (const model of value.models) {
      if (!model.eligible) unavailable += 1
      else if (model.tier === "off") off += 1
      else live += 1
    }
    return { live, off, unavailable }
  }, [query.data])

  const [draftWeights, setDraftWeights] = useState<Record<string, string>>({})

  const setTier = async (model: AdminCodeModel, tier: Tier) => {
    try {
      await action.mutateAsync({
        path: "/code/models",
        body: {
          id: model.id,
          tier,
          unlimited: Boolean(model.unlimited),
          usageWeight: clampWeight(model.usageWeight ?? 1),
        },
      })
      setMessage(`${model.name} is ${TIER_LABEL[tier]} in Orlon Code.`)
    } catch {
      // The action error is rendered below.
    }
  }

  const setWeight = async (
    model: AdminCodeModel,
    tier: Tier,
    nextWeight: number
  ) => {
    const clamped = clampWeight(nextWeight)
    setDraftWeights((prev) => {
      const next = { ...prev }
      delete next[model.id]
      return next
    })
    const previous = queryClient.getQueryData<AdminCodeModels>([
      "admin",
      "code-models",
    ])
    queryClient.setQueryData<AdminCodeModels>(
      ["admin", "code-models"],
      (old) =>
        old
          ? {
              ...old,
              models: old.models.map((m) =>
                m.id === model.id ? { ...m, usageWeight: clamped } : m
              ),
              codeWeights: {
                ...(old.codeWeights ?? {}),
                [model.id]: clamped,
              },
            }
          : old
    )
    try {
      await action.mutateAsync({
        path: "/code/models",
        body: {
          id: model.id,
          tier,
          unlimited: Boolean(model.unlimited),
          usageWeight: clamped,
        },
      })
      setMessage(
        `${model.name} usage weight set to ${formatWeight(clamped)} in Orlon Code.`
      )
    } catch {
      if (previous) {
        queryClient.setQueryData(["admin", "code-models"], previous)
      }
    }
  }

  const toggleUnlimited = async (model: AdminCodeModel, tier: Tier) => {
    const nextUnlimited = !model.unlimited
    const previous = queryClient.getQueryData<AdminCodeModels>([
      "admin",
      "code-models",
    ])
    queryClient.setQueryData<AdminCodeModels>(
      ["admin", "code-models"],
      (old) =>
        old
          ? {
              ...old,
              models: old.models.map((m) =>
                m.id === model.id ? { ...m, unlimited: nextUnlimited } : m
              ),
            }
          : old
    )
    try {
      await action.mutateAsync({
        path: "/code/models",
        body: {
          id: model.id,
          tier,
          unlimited: nextUnlimited,
          usageWeight: clampWeight(model.usageWeight ?? 1),
        },
      })
      setMessage(
        nextUnlimited
          ? `${model.name} marked Unlimited in Orlon Code.`
          : `${model.name} now counts toward usage in Orlon Code.`
      )
    } catch {
      if (previous) {
        queryClient.setQueryData(["admin", "code-models"], previous)
      }
    }
  }

  if (!canView) {
    return (
      <SectionLocked
        title="Code models"
        detail="Ask the owner to add Models to your admin access. Viewing is enough to see the catalogue; managing is needed to change what Orlon Code offers."
      />
    )
  }

  return (
    <div className="space-y-4">
      <PageHead
        title="Code models"
        description="What Orlon Code can use, which plan it belongs to, and what each model costs."
      >
        <div className="flex items-center gap-1.5 text-xs">
          <Chip>{counts.live} live</Chip>
          <Chip tone={counts.off ? "warning" : "default"}>
            {counts.off} off
          </Chip>
          <Chip>{counts.unavailable} unavailable</Chip>
        </div>
      </PageHead>

      <CodeUpdatePusher canManage={canManage} />

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative w-full min-w-0 sm:w-auto sm:max-w-xs sm:flex-1">
          <span className="sr-only">Search models</span>
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2"
            strokeWidth={1.8}
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search models"
            className="h-8 rounded-full pl-8 text-[12px]"
          />
        </label>
        <AdminSelect
          value={filter}
          onValueChange={(v) => setFilter(v as Filter)}
          options={[
            { value: "all", label: "All models" },
            { value: "free", label: "Free" },
            { value: "go", label: "Go" },
            { value: "plus", label: "Plus" },
            { value: "pro", label: "Pro" },
            { value: "off", label: "Turned off" },
            { value: "unavailable", label: "Unavailable" },
          ]}
          className="w-auto rounded-full px-3 text-xs"
          aria-label="Filter models"
        />
        <p className="text-muted-foreground ml-auto text-xs">
          {query.data ? `${models.length} shown` : "Loading"}
        </p>
      </div>

      {message && (
        <div className="border-border/60 bg-card flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs">
          <span className="text-foreground/90">{message}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label="Dismiss notice"
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="size-3.5" strokeWidth={2} />
          </button>
        </div>
      )}
      {action.isError && (
        <div className="border-destructive/30 bg-destructive/10 text-destructive rounded-xl border px-3.5 py-2 text-xs">
          {action.error.message}
        </div>
      )}

      {query.isPending ? (
        <AdminSkeleton rows={5} />
      ) : query.isError || !query.data ? (
        <AdminQueryError error={query.error} onRetry={() => query.refetch()} />
      ) : models.length === 0 ? (
        <AdminEmpty
          icon={Cpu}
          title="No models match"
          detail="Change the search or filter to see the rest of the catalog."
        />
      ) : (
        <div className="border-border/65 bg-card overflow-hidden rounded-xl border dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]">
          <div className="divide-border/45 divide-y">
            {models.map((model) => {
              const tier = TIERS.includes(model.tier as Tier)
                ? (model.tier as Tier)
                : "free"
              return (
                <div
                  key={model.id}
                  className="hover:bg-accent/35 flex flex-col gap-2.5 px-4 py-3 transition-colors md:flex-row md:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="bg-muted/50 border-border/50 grid size-8 shrink-0 place-items-center rounded-lg border">
                      <AdminModelIcon model={model} className="size-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-[13px] font-medium">
                          {model.name}
                        </p>
                        <span className="border-border/60 bg-muted/40 text-muted-foreground rounded-full border px-1.5 py-0.5 text-[11px]">
                          {model.provider || model.id.split("/")[0]}
                        </span>
                        {model.vision && (
                          <span className="bg-muted/55 text-muted-foreground rounded-md px-1.5 py-0.5 text-[11px]">
                            Vision
                          </span>
                        )}
                        {model.reasoning && (
                          <span className="bg-muted/55 text-muted-foreground rounded-md px-1.5 py-0.5 text-[11px]">
                            Reasoning
                          </span>
                        )}
                        {model.unlimited && (
                          <Chip tone="success">
                            {tier === "free" || model.free
                              ? "Free | Unlimited"
                              : "Unlimited"}
                          </Chip>
                        )}
                        {model.eligible && tier === "off" && (
                          <Chip tone="warning">Off</Chip>
                        )}
                      </div>
                      <p className="text-muted-foreground mt-0.5 truncate font-mono text-[11.5px]">
                        {model.id}
                      </p>
                      {!model.eligible && model.reason && (
                        <p className="text-muted-foreground/70 mt-0.5 text-xs">
                          {model.reason}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-muted-foreground flex shrink-0 flex-wrap items-center gap-2 text-xs tabular-nums">
                    <span title="Base input / output per million tokens">
                      {moneyPerMillion(model.in)} / {moneyPerMillion(model.out)}
                    </span>
                    <span
                      className="text-foreground/75"
                      title="Estimated weighted usage charge per million tokens"
                    >
                      {estimatedChargeLabel(
                        model,
                        model.usageWeight ?? 1
                      )}
                    </span>
                    {!canManage ? (
                      <Chip>
                        {model.eligible
                          ? `${TIER_LABEL[tier]} · ${formatWeight(model.usageWeight ?? 1)}`
                          : "Unavailable"}
                      </Chip>
                    ) : !model.eligible ? (
                      <Chip tone="warning">Unavailable</Chip>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div
                          className={cn(
                            "border-border/60 bg-background flex h-7 items-center gap-1.5 rounded-full border px-2",
                            model.unlimited && "opacity-50"
                          )}
                          title={
                            model.unlimited
                              ? "Disabled while Unlimited is enabled"
                              : "Usage weight multiplier (0.1× to 500×)"
                          }
                        >
                          <input
                            type="range"
                            min={0}
                            max={SLIDER_MAX}
                            step={1}
                            disabled={
                              action.isPending || Boolean(model.unlimited)
                            }
                            aria-label={`Usage weight slider for ${model.name}`}
                            value={weightToSlider(model.usageWeight ?? 1)}
                            onChange={(e) => {
                              const w = sliderToWeight(Number(e.target.value))
                              setDraftWeights((prev) => ({
                                ...prev,
                                [model.id]: String(w),
                              }))
                            }}
                            onMouseUp={(e) => {
                              const w = sliderToWeight(
                                Number((e.target as HTMLInputElement).value)
                              )
                              if (w !== clampWeight(model.usageWeight ?? 1)) {
                                void setWeight(model, tier, w)
                              }
                            }}
                            onTouchEnd={(e) => {
                              const w = sliderToWeight(
                                Number((e.target as HTMLInputElement).value)
                              )
                              if (w !== clampWeight(model.usageWeight ?? 1)) {
                                void setWeight(model, tier, w)
                              }
                            }}
                            onKeyUp={(e) => {
                              const w = sliderToWeight(
                                Number((e.target as HTMLInputElement).value)
                              )
                              if (w !== clampWeight(model.usageWeight ?? 1)) {
                                void setWeight(model, tier, w)
                              }
                            }}
                            className="accent-foreground h-1 w-20 cursor-pointer disabled:cursor-not-allowed"
                          />
                          <input
                            type="number"
                            min={MIN_WEIGHT}
                            max={MAX_WEIGHT}
                            step="0.1"
                            disabled={
                              action.isPending || Boolean(model.unlimited)
                            }
                            aria-label={`Usage weight for ${model.name}`}
                            value={
                              draftWeights[model.id] ??
                              String(clampWeight(model.usageWeight ?? 1))
                            }
                            onChange={(e) =>
                              setDraftWeights((prev) => ({
                                ...prev,
                                [model.id]: e.target.value,
                              }))
                            }
                            onBlur={() => {
                              const raw = draftWeights[model.id]
                              if (raw === undefined) return
                              const parsed = Number(raw)
                              if (Number.isFinite(parsed)) {
                                const next = clampWeight(parsed)
                                if (next !== clampWeight(model.usageWeight ?? 1)) {
                                  void setWeight(model, tier, next)
                                  return
                                }
                              }
                              setDraftWeights((prev) => {
                                const copy = { ...prev }
                                delete copy[model.id]
                                return copy
                              })
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                ;(e.target as HTMLInputElement).blur()
                              }
                            }}
                            className="text-foreground w-12 bg-transparent text-right text-xs tabular-nums outline-none disabled:cursor-not-allowed"
                          />
                          <span className="text-muted-foreground text-[11px]">
                            ×
                          </span>
                          {clampWeight(model.usageWeight ?? 1) !== 1 &&
                            !model.unlimited && (
                              <button
                                type="button"
                                disabled={action.isPending}
                                onClick={() => void setWeight(model, tier, 1)}
                                title="Reset weight to 1×"
                                className="text-muted-foreground hover:text-foreground ml-0.5 text-[11px] font-medium transition-colors disabled:opacity-50"
                              >
                                Reset
                              </button>
                            )}
                        </div>
                        <button
                          type="button"
                          aria-pressed={Boolean(model.unlimited)}
                          disabled={action.isPending}
                          onClick={() => void toggleUnlimited(model, tier)}
                          title="Exclude this model from usage limits in Orlon Code"
                          className={cn(
                            "focus-visible:ring-ring inline-flex h-7 items-center rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 disabled:opacity-50",
                            model.unlimited
                              ? "border-success/35 bg-success/12 text-success"
                              : "border-border/60 bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {model.unlimited ? "Unlimited" : "Standard"}
                        </button>
                        <AdminSelect
                          value={tier}
                          onValueChange={(v) => void setTier(model, v as Tier)}
                          options={TIERS.map((option) => ({
                            value: option,
                            label: TIER_LABEL[option],
                          }))}
                          disabled={action.isPending}
                          aria-label={`Access for ${model.name} in Orlon Code`}
                          className="h-7 w-auto rounded-full px-2.5 text-xs"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <p className="text-muted-foreground text-xs leading-4">
        This list is separate from chat. A model can be Free here and Pro in
        Models, or off in one and available in the other. Cloudflare routes,
        uncensored models and removed models cannot run in Orlon Code.
        {!query.data?.configured &&
          " Until you change a tier here, Code follows the Models tiers."}
        {!canManage &&
          " Your access is view-only; ask the owner to add model management."}
      </p>
    </div>
  )
}
