"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import {
  AdminEmpty,
  AdminQueryError,
  AdminSkeleton,
} from "@/app/admin/admin-state"
import { Chip, PageHead, SectionLocked } from "@/app/admin/admin-ui"
import { useAdminAction, useAdminCodeModels } from "@/app/admin/use-admin"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import type { AdminCodeModel } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { CheckCircle2, Code2, Search, SlidersHorizontal } from "lucide-react"
import { useMemo, useState } from "react"

type Filter = "all" | "enabled" | "hidden" | "unavailable"

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "All" },
  { value: "enabled", label: "On" },
  { value: "hidden", label: "Hidden" },
  { value: "unavailable", label: "Unavailable" },
]

const TIER: Record<string, string> = {
  free: "Free",
  go: "Go",
  plus: "Plus",
  pro: "Pro",
  off: "Off",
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
        if (filter === "enabled" && !model.enabled) return false
        if (filter === "hidden" && (!model.eligible || model.enabled)) return false
        if (filter === "unavailable" && model.eligible) return false
        if (!needle) return true
        return `${model.name} ${model.id} ${model.provider ?? ""}`
          .toLowerCase()
          .includes(needle)
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [query.data, filter, search])

  const counts = useMemo(() => {
    const value = query.data
    if (!value) return { enabled: 0, hidden: 0, unavailable: 0 }
    let enabled = 0
    let hidden = 0
    let unavailable = 0
    for (const model of value.models) {
      if (model.enabled) enabled += 1
      else if (model.eligible) hidden += 1
      else unavailable += 1
    }
    return { enabled, hidden, unavailable }
  }, [query.data])

  const setEnabled = async (model: AdminCodeModel, enabled: boolean) => {
    try {
      await action.mutateAsync({
        path: "/code/models",
        body: { id: model.id, enabled },
      })
      setMessage(`${model.name} is ${enabled ? "on" : "hidden"} in Orlon Code.`)
    } catch {
      // The action error is rendered below.
    }
  }

  if (!canView) {
    return (
      <SectionLocked
        title="Code models"
        detail="Ask the owner to add Models to your admin access. Viewing is enough to see the list; managing is needed to change what Orlon Code offers."
      />
    )
  }

  return (
    <div className="space-y-4">
      <PageHead
        title="Orlon Code models"
        description="Choose which models appear in the Orlon Code desktop app. Chat plans still decide who can use each model."
      >
        <div className="flex items-center gap-1.5 text-[10px]">
          <Chip tone="success">{counts.enabled} on</Chip>
          <Chip tone={counts.hidden ? "warning" : "default"}>
            {counts.hidden} hidden
          </Chip>
          {counts.unavailable > 0 && (
            <Chip>{counts.unavailable} unavailable</Chip>
          )}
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
        <div className="border-border/60 bg-card flex h-8 items-center rounded-full border p-0.5">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              aria-pressed={filter === item.value}
              className={cn(
                "h-7 rounded-full px-2.5 text-[10px] font-medium transition-colors",
                filter === item.value
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="text-muted-foreground ml-auto text-[10px]">
          {query.data ? `${models.length} shown` : "Loading"}
        </p>
      </div>

      {message && (
        <p className="text-muted-foreground flex items-center gap-1.5 text-[10px]">
          <CheckCircle2 className="text-success size-3" strokeWidth={2} />
          {message}
        </p>
      )}
      {action.isError && (
        <p className="text-destructive text-[10px]">{action.error.message}</p>
      )}

      {query.isPending ? (
        <AdminSkeleton rows={6} />
      ) : query.isError || !query.data ? (
        <AdminQueryError
          error={query.error}
          onRetry={() => query.refetch()}
        />
      ) : models.length === 0 ? (
        <AdminEmpty
          icon={Code2}
          title="No models match"
          detail="Change the search or filter to see the rest of the catalogue."
        />
      ) : (
        <div className="border-border/60 bg-card overflow-hidden rounded-lg border">
          <div className="divide-border/40 divide-y">
            {models.map((model) => (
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
                    <Chip tone={model.tier === "off" ? "warning" : "default"}>
                      {TIER[model.tier ?? ""] ?? model.tier ?? "Free"}
                    </Chip>
                    {model.uncensored && (
                      <span className="text-muted-foreground text-[9px]">
                        18+
                      </span>
                    )}
                    {model.vision && (
                      <span className="text-muted-foreground text-[9px]">
                        Vision
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground mt-0.5 truncate font-mono text-[9px]">
                    {model.id}
                  </p>
                  {!model.enabled && model.eligible && (
                    <p className="text-muted-foreground mt-0.5 text-[9px]">
                      Hidden from the Orlon Code model picker.
                    </p>
                  )}
                  {model.reason && (
                    <p className="text-warning mt-0.5 text-[9px]">
                      {model.reason}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={cn(
                      "text-[10px]",
                      model.enabled
                        ? "text-muted-foreground"
                        : "text-muted-foreground/70"
                    )}
                  >
                    {model.enabled ? "On" : "Hidden"}
                  </span>
                  <Switch
                    checked={model.enabled}
                    disabled={!canManage || !model.eligible || action.isPending}
                    onCheckedChange={(enabled) => void setEnabled(model, enabled)}
                    aria-label={`${model.enabled ? "Hide" : "Show"} ${model.name} in Orlon Code`}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="border-border/40 text-muted-foreground flex items-start gap-1.5 border-t px-3.5 py-2 text-[9px] leading-4">
            <SlidersHorizontal className="mt-0.5 size-3 shrink-0" strokeWidth={1.8} />
            <span>
              A model must be on in Models and must support tool calls before
              Orlon Code can offer it. Changes apply the next time the model
              list refreshes in the app.
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
