"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { AdminCodeModel, AdminCodeModels, AdminPromoModel } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import { Cpu, Search, X } from "lucide-react"
import { useMemo, useState } from "react"

type Tier = "free" | "plus" | "pro" | "off"
const TIERS: Tier[] = ["free", "plus", "pro", "off"]
const TIER_LABEL: Record<Tier, string> = {
  off: "Off",
  free: "Free",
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
  const [promoEditing, setPromoEditing] = useState<string | null>(null)
  const [promoError, setPromoError] = useState<string | null>(null)
  const [promoDrafts, setPromoDrafts] = useState<
    Record<string, { name: string; limit: string; windowHours: string }>
  >({})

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
        // Routes Orlon Code cannot run are hidden unless the Unavailable filter is chosen.
        if (filter === "unavailable" && model.eligible) return false
        if (filter !== "unavailable" && !model.eligible) return false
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

  const remove = async (model: AdminCodeModel) => {
    try {
      await action.mutateAsync({
        path: "/models/remove",
        body: { id: model.id },
      })
      setMessage(
        `${model.name} removed from Chat and Orlon Code. Restore it from the Models page's Removed filter.`
      )
    } catch {
      // The action error is rendered below.
    }
  }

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
      setMessage(`${model.name} is now ${TIER_LABEL[tier]} in Chat and Orlon Code.`)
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
        `${model.name} usage weight set to ${formatWeight(clamped)} for Chat and Orlon Code.`
      )
    } catch {
      if (previous) {
        queryClient.setQueryData(["admin", "code-models"], previous)
      }
    }
  }

  const promoWindowLabel = (hours: number) => {
    if (hours >= 24 && hours % 24 === 0) return `${hours / 24}d`
    return `${hours}h`
  }

  const openPromo = (model: AdminCodeModel) => {
    setPromoError(null)
    if (promoEditing === model.id) {
      setPromoEditing(null)
      return
    }
    setPromoEditing(model.id)
    setPromoDrafts((prev) => ({
      ...prev,
      [model.id]: {
        name: model.promo?.name ?? "",
        limit: String(model.promo?.limit ?? 50),
        windowHours: String(model.promo?.windowHours ?? 24),
      },
    }))
  }

  const closePromo = () => {
    setPromoEditing(null)
    setPromoError(null)
  }

  const savePromo = async (
    model: AdminCodeModel,
    tier: Tier,
    promo: AdminPromoModel | null
  ) => {
    setPromoError(null)
    try {
      await action.mutateAsync({
        path: "/code/models",
        body: {
          id: model.id,
          tier,
          unlimited: Boolean(model.unlimited),
          usageWeight: clampWeight(model.usageWeight ?? 1),
          promo,
        },
      })
      setPromoEditing(null)
      setMessage(
        promo
          ? `${model.name} now has a promotional allowance of ${promo.limit} requests every ${promoWindowLabel(promo.windowHours)}.`
          : `${model.name} now uses the shared allowance.`
      )
    } catch (error) {
      setPromoError(
        error instanceof Error
          ? error.message
          : "Could not save promotional usage right now."
      )
    }
  }

  const submitPromo = (model: AdminCodeModel, tier: Tier) => {
    const draft = promoDrafts[model.id]
    if (!draft) return
    const limit = Number(draft.limit)
    const windowHours = Number(draft.windowHours)
    if (!Number.isInteger(limit) || limit < 1 || limit > 1_000_000) {
      setPromoError("Request limit must be a whole number of 1 or more.")
      return
    }
    if (!Number.isFinite(windowHours) || windowHours < 1 || windowHours > 2160) {
      setPromoError("Window must be between 1 and 2160 hours (90 days).")
      return
    }
    const name = draft.name.trim()
    void savePromo(model, tier, {
      ...(name ? { name: name.slice(0, 80) } : {}),
      limit,
      windowHours,
      enabled: true,
    })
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
          ? `${model.name} marked Unlimited in Chat and Orlon Code.`
          : `${model.name} now counts toward usage in Chat and Orlon Code.`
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
        description="Which Orlon Code can use, the shared plan tier, price, usage multiplier and promotional allowance. Changes mirror Chat."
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
                  className="hover:bg-accent/35 flex flex-col gap-2.5 px-4 py-3 transition-colors"
                >
                  <div className="flex flex-col gap-2.5 xl:flex-row xl:flex-wrap xl:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3 xl:min-w-56 xl:basis-56">
                    <div className="bg-muted/50 border-border/50 grid size-8 pointer-coarse:size-11 shrink-0 place-items-center rounded-lg border">
                      <AdminModelIcon model={model} className="size-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p
                          className="min-w-0 truncate text-[13px] font-medium"
                          title={`${model.name} · ${model.id}`}
                        >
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
                        {model.promo && (
                          <Chip tone="success">
                            Promo · {model.promo.limit} requests / {promoWindowLabel(model.promo.windowHours)}
                          </Chip>
                        )}
                      </div>
                      <p
                        className="text-muted-foreground mt-0.5 min-w-0 truncate font-mono text-[11.5px]"
                        title={model.id}
                      >
                        {model.id}
                      </p>
                      {!model.eligible && model.reason && (
                        <p className="text-muted-foreground/70 mt-0.5 text-xs">
                          {model.reason}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-muted-foreground flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5 text-xs tabular-nums xl:flex-none">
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
                          title="Exclude this model from usage limits in Chat and Orlon Code"
                          className={cn(
                            "focus-visible:ring-ring inline-flex h-7 pointer-coarse:min-h-11 items-center rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 disabled:opacity-50",
                            model.unlimited
                              ? "border-success/35 bg-success/12 text-success"
                              : "border-border/60 bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {model.unlimited ? "Unlimited" : "Standard"}
                        </button>
                        <button
                          type="button"
                          aria-pressed={promoEditing === model.id}
                          disabled={action.isPending}
                          onClick={() => openPromo(model)}
                          title="Give this model its own promotional request window"
                          className={cn(
                            "focus-visible:ring-ring inline-flex h-7 pointer-coarse:min-h-11 items-center rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 disabled:opacity-50",
                            model.promo
                              ? "border-success/35 bg-success/12 text-success"
                              : "border-border/60 bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {model.promo ? "Promo" : "Add promo"}
                        </button>
                        <AdminSelect
                          value={tier}
                          onValueChange={(v) => void setTier(model, v as Tier)}
                          options={TIERS.map((option) => ({
                            value: option,
                            label: TIER_LABEL[option],
                          }))}
                          disabled={action.isPending}
                          aria-label={`Access for ${model.name}`}
                          className="h-7 pointer-coarse:min-h-11 w-auto rounded-full px-2.5 text-xs pointer-coarse:text-base"
                        />
                        <AdminConfirm
                          title="Remove this model?"
                          description={
                            <p>
                              <strong>{model.name}</strong> will disappear from
                              the model selector in Chat and Orlon Code. You can
                              restore it from the Models page&apos;s Removed
                              filter.
                            </p>
                          }
                          confirmLabel="Remove"
                          destructive
                          onConfirm={() => remove(model)}
                        >
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-destructive h-7 pointer-coarse:min-h-11 rounded-full px-2 text-xs"
                            disabled={action.isPending}
                          >
                            Remove
                          </Button>
                        </AdminConfirm>
                      </div>
                    )}
                  </div>
                  </div>
                  {canManage && model.eligible && promoEditing === model.id && (
                    <div className="border-border/50 bg-muted/20 flex flex-wrap items-end gap-3 rounded-lg border p-3">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="text-[12px] font-medium">Promotional allowance</p>
                        <p className="text-muted-foreground mt-0.5 text-[11px] leading-4">
                          This model gets its own request meter and reset window instead of using the shared daily
                          allowance. Other models stay on the shared allowance.
                        </p>
                      </div>
                      <label className="text-muted-foreground flex flex-col gap-1 text-[11px]">
                        Display name (optional)
                        <Input
                          value={promoDrafts[model.id]?.name ?? ""}
                          onChange={(event) =>
                            setPromoDrafts((prev) => ({
                              ...prev,
                              [model.id]: { ...prev[model.id], name: event.target.value },
                            }))
                          }
                          placeholder={model.name}
                          className="h-7 w-40 text-xs"
                        />
                      </label>
                      <label className="text-muted-foreground flex flex-col gap-1 text-[11px]">
                        Requests
                        <Input
                          type="number"
                          min={1}
                          value={promoDrafts[model.id]?.limit ?? ""}
                          onChange={(event) =>
                            setPromoDrafts((prev) => ({
                              ...prev,
                              [model.id]: { ...prev[model.id], limit: event.target.value },
                            }))
                          }
                          className="h-7 w-20 text-xs tabular-nums"
                        />
                      </label>
                      <label className="text-muted-foreground flex flex-col gap-1 text-[11px]">
                        Window (hours)
                        <Input
                          type="number"
                          min={1}
                          max={2160}
                          value={promoDrafts[model.id]?.windowHours ?? ""}
                          onChange={(event) =>
                            setPromoDrafts((prev) => ({
                              ...prev,
                              [model.id]: { ...prev[model.id], windowHours: event.target.value },
                            }))
                          }
                          className="h-7 w-24 text-xs tabular-nums"
                        />
                      </label>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          disabled={action.isPending}
                          onClick={() => submitPromo(model, tier)}
                        >
                          Save promo
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={action.isPending || !model.promo}
                          onClick={() => void savePromo(model, tier, null)}
                        >
                          Use shared
                        </Button>
                        <Button size="sm" variant="ghost" onClick={closePromo}>
                          Cancel
                        </Button>
                      </div>
                      {promoError && (
                        <p role="alert" className="text-destructive basis-full text-xs">
                          {promoError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <p className="text-muted-foreground text-xs leading-4">
        Chat and Orlon Code share one model list: tier, removal, multiplier and
        promotional allowance changes mirror both places. Orlon Code only
        filters out technical routes it cannot run, such as Cloudflare routes,
        uncensored models and removed models.
        {!canManage &&
          " Your access is view-only; ask the owner to add model management."}
      </p>
    </div>
  )
}
