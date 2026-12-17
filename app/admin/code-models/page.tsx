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
import {
  clampWeight,
  estimatedChargeLabel,
  formatMoneyPerMillion,
  formatWeight,
  modelPriceIn,
  modelPriceOut,
  sourceApiOf,
  PlanFit,
  UsageWeightControl,
} from "@/app/admin/model-weight-ui"
import { useAdminAction, useAdminCodeModels, useAdminConfig } from "@/app/admin/use-admin"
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

export default function CodeModelsPage() {
  const { can } = useAdminPermissions()
  const canView = can("models.view")
  const canManage = can("models.manage")
  const queryClient = useQueryClient()
  const query = useAdminCodeModels(canView)
  // Plans' allowances, so each model shows how many typical messages fit a day.
  const config = useAdminConfig(canView)
  const action = useAdminAction()
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [apiFilter, setApiFilter] = useState<string>("all")
  const [message, setMessage] = useState<string | null>(null)
  const [draftWeights, setDraftWeights] = useState<Record<string, string>>({})

  const apiOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const model of query.data?.models ?? []) {
      const api = sourceApiOf(model)
      counts.set(api, (counts.get(api) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([api, count]) => ({
        value: api,
        label: `${api.replace(/^via\s+/, "")} (${count})`,
      }))
  }, [query.data])

  const models = useMemo(() => {
    const value = query.data
    if (!value) return []
    const needle = search.trim().toLowerCase()
    return value.models
      .filter((model) => {
        if (filter === "unavailable" && model.eligible) return false
        if (filter !== "all" && filter !== "unavailable" && model.tier !== filter) {
          return false
        }
        if (apiFilter !== "all" && sourceApiOf(model) !== apiFilter) {
          return false
        }
        if (!needle) return true
        return `${model.name} ${model.id} ${model.provider ?? ""} ${sourceApiOf(model)}`
          .toLowerCase()
          .includes(needle)
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [query.data, filter, apiFilter, search])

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
        description="What Orlon Code can use, which plan it belongs to, what each model costs, and its usage multiplier."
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
            { value: "all", label: "All plans" },
            { value: "free", label: "Free" },
            { value: "go", label: "Go" },
            { value: "plus", label: "Plus" },
            { value: "pro", label: "Pro" },
            { value: "off", label: "Turned off" },
            { value: "unavailable", label: "Unavailable" },
          ]}
          className="w-auto rounded-full px-3 text-xs"
          aria-label="Filter models by plan"
        />
        {apiOptions.length > 1 && (
          <AdminSelect
            value={apiFilter}
            onValueChange={setApiFilter}
            options={[
              {
                value: "all",
                label: `All providers (${query.data?.models.length ?? 0})`,
              },
              ...apiOptions,
            ]}
            className="w-auto rounded-full px-3 text-xs"
            aria-label="Filter models by provider"
          />
        )}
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
              const currentWeight = clampWeight(model.usageWeight ?? 1)
              const draftRaw = draftWeights[model.id]
              const parsedDraft = draftRaw !== undefined ? Number(draftRaw) : NaN
              const liveWeight = Number.isFinite(parsedDraft)
                ? clampWeight(parsedDraft)
                : currentWeight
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
                      {formatMoneyPerMillion(modelPriceIn(model))} /{" "}
                      {formatMoneyPerMillion(modelPriceOut(model))}
                    </span>
                    <span
                      className="text-foreground/75"
                      title="Estimated weighted usage charge per million tokens"
                    >
                      {estimatedChargeLabel(model, liveWeight)}
                    </span>
                    <PlanFit model={model} weight={liveWeight} unlimited={Boolean(model.unlimited)} plans={config.data?.plans} />
                    {!canManage ? (
                      <Chip>
                        {model.eligible
                          ? `${TIER_LABEL[tier]} · ${formatWeight(currentWeight)}`
                          : "Unavailable"}
                      </Chip>
                    ) : !model.eligible ? (
                      <Chip tone="warning">Unavailable</Chip>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <UsageWeightControl
                          modelName={model.name}
                          weight={currentWeight}
                          draftValue={draftWeights[model.id]}
                          disabled={action.isPending}
                          unlimited={Boolean(model.unlimited)}
                          busy={action.isPending}
                          onDraftChange={(v) =>
                            setDraftWeights((prev) => ({
                              ...prev,
                              [model.id]: v,
                            }))
                          }
                          onDraftClear={() =>
                            setDraftWeights((prev) => {
                              const next = { ...prev }
                              delete next[model.id]
                              return next
                            })
                          }
                          onCommit={(nextWeight) =>
                            void setWeight(model, tier, nextWeight)
                          }
                        />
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
