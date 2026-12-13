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
  SectionLocked,
} from "@/app/admin/admin-ui"
import { useAdminAction, useAdminCodeModels } from "@/app/admin/use-admin"
import { Input } from "@/components/ui/input"
import type { AdminCodeModel, AdminCodeModels } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import { Cpu, Search, X } from "lucide-react"
import { useMemo, useState } from "react"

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

/**
 * Which API serves a model: namespaced gateway ids (`martllm:` /
 * `gpurouter:`) label the gateway; anything else is served by its direct
 * provider. Mirrors app/admin/models/page.tsx.
 */
function sourceApiOf(model: {
  id: string
  provider?: string
  sourceApi?: string
}) {
  if (model.sourceApi) return model.sourceApi
  if (model.id.startsWith("martllm:")) return "via MartLLM"
  if (model.id.startsWith("gpurouter:")) return "via GPU Router"
  return model.provider || model.id.split("/")[0] || "Direct"
}

function priceIn(model: AdminCodeModel) {
  return model.in ?? (model.inputUsd !== undefined ? model.inputUsd / 1_000_000 : undefined)
}
function priceOut(model: AdminCodeModel) {
  return model.out ?? (model.outputUsd !== undefined ? model.outputUsd / 1_000_000 : undefined)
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
  const pin = priceIn(model)
  const pout = priceOut(model)
  if (!pin && !pout) return `Free × ${formatWeight(w)}`
  return `Est. ${moneyPerMillion(pin !== undefined ? pin * w : undefined)} / ${moneyPerMillion(pout !== undefined ? pout * w : undefined)}`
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
            className="h-8 pointer-coarse:min-h-11 rounded-full pl-8 text-[12px] pointer-coarse:text-base"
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
        <div
          role="status"
          className="border-border/60 bg-card flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs"
        >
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
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive rounded-xl border px-3.5 py-2 text-xs"
        >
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
        <div className="border-border/60 bg-card overflow-hidden rounded-xl border">
          <div className="divide-border/45 divide-y">
            {models.map((model) => {
              const tier = TIERS.includes(model.tier as Tier)
                ? (model.tier as Tier)
                : "free"
              return (
                <div
                  key={model.id}
                  className="hover:bg-accent/35 flex flex-col gap-2.5 px-4 py-3 transition-colors xl:flex-row xl:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="bg-muted/50 border-border/50 grid size-8 pointer-coarse:size-11 shrink-0 place-items-center rounded-lg border">
                      <AdminModelIcon model={model} className="size-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-[13px] font-medium">
                          {model.name}
                        </p>
                        <span className="border-border/60 bg-muted/40 text-muted-foreground rounded-full border px-1.5 py-0.5 text-[11px]">
                          {sourceApiOf(model)}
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
                      {moneyPerMillion(priceIn(model))} / {moneyPerMillion(priceOut(model))}
                    </span>
                    {(() => {
                      const draftRaw = draftWeights[model.id]
                      const parsedDraft =
                        draftRaw !== undefined ? Number(draftRaw) : NaN
                      const liveWeight = Number.isFinite(parsedDraft)
                        ? clampWeight(parsedDraft)
                        : clampWeight(model.usageWeight ?? 1)
                      return (
                        <span
                          className="text-foreground/75"
                          title="Estimated weighted usage charge per million tokens"
                        >
                          {estimatedChargeLabel(model, liveWeight)}
                        </span>
                      )
                    })()}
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
                            "border-border/60 bg-background flex h-7 pointer-coarse:min-h-11 items-center gap-1.5 rounded-full border px-2",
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
                            value={weightToSlider(
                              (() => {
                                const raw = draftWeights[model.id]
                                const n = raw !== undefined ? Number(raw) : NaN
                                return Number.isFinite(n)
                                  ? clampWeight(n)
                                  : clampWeight(model.usageWeight ?? 1)
                              })()
                            )}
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
                            className="accent-foreground h-1 w-20 cursor-pointer disabled:cursor-not-allowed pointer-coarse:h-2 pointer-coarse:w-28"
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
                            className="text-foreground w-12 bg-transparent text-right text-xs tabular-nums outline-none disabled:cursor-not-allowed pointer-coarse:w-16 pointer-coarse:text-base"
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
                                className="text-muted-foreground hover:text-foreground ml-0.5 text-[11px] font-medium transition-colors disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:px-2"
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
                            "focus-visible:ring-ring inline-flex h-7 pointer-coarse:min-h-11 items-center rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 disabled:opacity-50",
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
                          className="h-7 pointer-coarse:min-h-11 w-auto rounded-full px-2.5 text-xs pointer-coarse:text-base"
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
