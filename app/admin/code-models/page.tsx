"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import {
  AdminEmpty,
  AdminQueryError,
  AdminSkeleton,
} from "@/app/admin/admin-state"
import { Chip, PageHead, SectionLocked } from "@/app/admin/admin-ui"
import { useAdminAction, useAdminCodeModels } from "@/app/admin/use-admin"
import { Input } from "@/components/ui/input"
import type { AdminCodeModel } from "@/lib/admin/types"
import { Cpu, Search } from "lucide-react"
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

export default function CodeModelsPage() {
  const { can } = useAdminPermissions()
  const canView = can("models.view")
  const canManage = can("models.manage")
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

  const setTier = async (model: AdminCodeModel, tier: Tier) => {
    try {
      await action.mutateAsync({
        path: "/code/models",
        body: { id: model.id, tier },
      })
      setMessage(`${model.name} is ${TIER_LABEL[tier]} in Orlon Code.`)
    } catch {
      // The action error is rendered below.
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
        <div className="flex items-center gap-1.5 text-[10px]">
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
            className="h-8 rounded-full pl-8 text-[12px]"
          />
        </label>
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value as Filter)}
          className="border-input bg-background focus-visible:ring-ring h-8 rounded-full border px-2.5 text-[11px] outline-none focus-visible:ring-[3px]"
          aria-label="Filter models"
        >
          <option value="all">All models</option>
          <option value="free">Free</option>
          <option value="go">Go</option>
          <option value="plus">Plus</option>
          <option value="pro">Pro</option>
          <option value="off">Turned off</option>
          <option value="unavailable">Unavailable</option>
        </select>
        <p className="text-muted-foreground ml-auto text-[10px]">
          {query.data ? `${models.length} shown` : "Loading"}
        </p>
      </div>

      {message && (
        <p className="text-muted-foreground text-[10px]">{message}</p>
      )}
      {action.isError && (
        <p className="text-destructive text-[10px]">{action.error.message}</p>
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
        <div className="border-border/60 bg-card overflow-hidden rounded-lg border">
          <div className="divide-border/40 divide-y">
            {models.map((model) => {
              const tier = TIERS.includes(model.tier as Tier)
                ? (model.tier as Tier)
                : "free"
              return (
                <div
                  key={model.id}
                  className="flex flex-col gap-2 px-3.5 py-2.5 md:flex-row md:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[12px] font-medium">
                        {model.name}
                      </p>
                      <span className="border-border/60 text-muted-foreground rounded-full border px-1.5 py-0.5 text-[9px]">
                        {model.provider || model.id.split("/")[0]}
                      </span>
                      {model.vision && (
                        <span className="text-muted-foreground text-[9px]">
                          Vision
                        </span>
                      )}
                      {model.reasoning && (
                        <span className="text-muted-foreground text-[9px]">
                          Reasoning
                        </span>
                      )}
                      {model.eligible && tier === "off" && (
                        <Chip tone="warning">Off</Chip>
                      )}
                    </div>
                    <p className="text-muted-foreground mt-0.5 truncate font-mono text-[9px]">
                      {model.id}
                    </p>
                    {!model.eligible && model.reason && (
                      <p className="text-muted-foreground/70 mt-0.5 text-[9px]">
                        {model.reason}
                      </p>
                    )}
                  </div>
                  <div className="text-muted-foreground flex shrink-0 flex-wrap items-center gap-2 text-[10px] tabular-nums">
                    <span title="Input / output per million tokens">
                      {moneyPerMillion(model.in)} / {moneyPerMillion(model.out)}
                    </span>
                    {!canManage ? (
                      <Chip>
                        {model.eligible ? TIER_LABEL[tier] : "Unavailable"}
                      </Chip>
                    ) : !model.eligible ? (
                      <Chip tone="warning">Unavailable</Chip>
                    ) : (
                      <select
                        value={tier}
                        onChange={(event) =>
                          void setTier(model, event.target.value as Tier)
                        }
                        disabled={action.isPending}
                        aria-label={`Access for ${model.name} in Orlon Code`}
                        className="border-input bg-background focus-visible:ring-ring h-7 rounded-full border px-2 text-[10px] outline-none focus-visible:ring-[3px]"
                      >
                        {TIERS.map((option) => (
                          <option key={option} value={option}>
                            {TIER_LABEL[option]}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <p className="text-muted-foreground text-[9px] leading-4">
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
