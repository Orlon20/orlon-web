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
  Panel,
  SectionLocked,
} from "@/app/admin/admin-ui"
import {
  useAdminAction,
  useAdminConfig,
  useAdminNewModels,
} from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { adminFetch } from "@/lib/admin/client"
import type {
  AdminConfig,
  AdminModel,
  AdminNewModel,
  AdminNewModels,
} from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import {
  Check,
  Cpu,
  Download,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react"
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

function tierOf(model: AdminModel, config: AdminConfig["config"]) {
  return (config?.models?.[model.id] || model.defaultTier || "free") as Tier
}

function isRemoved(model: AdminModel, config: AdminConfig["config"]) {
  return Boolean(config?.removed?.includes(model.id))
}

function isUnlimited(model: AdminModel, config: AdminConfig["config"]) {
  return Boolean(model.unlimited || config?.unlimited?.includes(model.id))
}

function moneyPerMillion(value: number | undefined) {
  if (!Number.isFinite(value)) return "—"
  return `$${((value as number) * 1_000_000).toFixed(2)}`
}

/**
 * Which API serves a model: namespaced gateway ids (`martllm:` /
 * `gpurouter:`) label the gateway; anything else is served by its direct
 * provider (upstream catalog). Derived from the id so discovered and live
 * rows are always labelled, even before upstream names a provider.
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

function ModelEditDialog({
  model,
  onClose,
}: {
  model: AdminModel
  onClose: () => void
}) {
  const action = useAdminAction()
  const [name, setName] = useState(model.name)
  const [description, setDescription] = useState(model.description ?? "")
  const [input, setInput] = useState(
    model.in === undefined ? "" : ((model.in as number) * 1_000_000).toFixed(2)
  )
  const [output, setOutput] = useState(
    model.out === undefined
      ? ""
      : ((model.out as number) * 1_000_000).toFixed(2)
  )
  const [vision, setVision] = useState(Boolean(model.vision))
  const [reasoning, setReasoning] = useState(Boolean(model.reasoning))

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    await action.mutateAsync({
      path: "/models/edit",
      body: {
        id: model.id,
        name: name.trim(),
        description: description.trim(),
        in: Number(input) / 1_000_000,
        out: Number(output) / 1_000_000,
        vision,
        reasoning,
      },
    })
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-0 rounded-lg p-5 sm:max-w-[440px]">
        <DialogHeader className="mb-3">
          <DialogTitle className="text-[15px]">Edit model</DialogTitle>
          <DialogDescription className="text-xs">
            {model.name} · <span className="font-mono">{model.id}</span>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex flex-col gap-3">
          <label className="grid gap-1.5 text-xs">
            <span className="text-muted-foreground">Display name</span>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              className="h-8 pointer-coarse:min-h-11 text-[12px] pointer-coarse:text-base"
              required
            />
          </label>
          <label className="grid gap-1.5 text-xs pointer-coarse:text-base">
            <span className="text-muted-foreground">Description</span>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={160}
              className="h-8 pointer-coarse:min-h-11 text-[12px] pointer-coarse:text-base"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="grid gap-1.5 text-xs pointer-coarse:text-base">
              <span className="text-muted-foreground">Input $ / 1M</span>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                className="h-8 pointer-coarse:min-h-11 text-[12px] pointer-coarse:text-base"
                required
              />
            </label>
            <label className="grid gap-1.5 text-xs">
              <span className="text-muted-foreground">Output $ / 1M</span>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={output}
                onChange={(event) => setOutput(event.target.value)}
                className="h-8 pointer-coarse:min-h-11 text-[12px] pointer-coarse:text-base"
                required
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-4 pt-0.5">
            <label className="flex items-center gap-2 text-xs">
              <Checkbox
                checked={vision}
                onCheckedChange={(value) => setVision(value === true)}
              />
              Sees images
            </label>
            <label className="flex items-center gap-2 text-xs">
              <Checkbox
                checked={reasoning}
                onCheckedChange={(value) => setReasoning(value === true)}
              />
              Reasoning
            </label>
          </div>
          <div className="border-border/50 bg-muted/40 rounded-md border px-2.5 py-2 text-xs leading-4">
            <p className="font-medium">
              Provider: {model.provider || "—"} · {sourceApiOf(model)}
            </p>
            <p className="text-muted-foreground mt-0.5">
              Provider credentials and endpoints stay in the deployment. The
              owner API edits the public catalogue entry, not secrets.
            </p>
          </div>
          <p
            role="alert"
            className={cn(
              "text-destructive min-h-4 text-xs",
              !action.isError && "opacity-0"
            )}
          >
            {action.error?.message}
          </p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 pointer-coarse:min-h-11 rounded-full px-3"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-8 pointer-coarse:min-h-11 rounded-full px-3"
              disabled={action.isPending}
            >
              {action.isPending && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              Save model
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function PendingModels({
  data,
  loading,
  checking,
  error,
  onCheck,
  onApprove,
  onDismiss,
  busy,
}: {
  data: AdminNewModels | undefined
  loading: boolean
  checking: boolean
  error: Error | null
  onCheck: () => void
  onApprove: (model: AdminNewModel, tier: string, unlimited: boolean) => Promise<void>
  onDismiss: (model: AdminNewModel) => Promise<void>
  busy: boolean
}) {
  const [search, setSearch] = useState("")
  const [showAll, setShowAll] = useState(false)
  const [tiers, setTiers] = useState<Record<string, Tier>>({})
  const [unlimitedMap, setUnlimitedMap] = useState<Record<string, boolean>>({})
  const models = (data?.models ?? []).filter((model) => {
    const query = search.trim().toLowerCase()
    if (!query) return true
    return `${model.name} ${model.id}`.toLowerCase().includes(query)
  })
  const visible = showAll ? models : models.slice(0, 6)
  const updated = data?.models.length ?? 0

  return (
    <Panel
      title="New models"
      hint="Live GPU Router and MartLLM models available for review"
      action={
        <div className="flex items-center gap-1.5">
          {data?.autoSynced && <Chip tone="success">Auto-sync on</Chip>}
          <Button
            variant="outline"
            size="sm"
            className="h-7 pointer-coarse:min-h-11 rounded-full px-2 text-xs"
            onClick={onCheck}
            disabled={checking}
          >
            <RefreshCw
              className={cn("size-3", checking && "animate-spin")}
              strokeWidth={1.8}
            />
            Refresh catalog
          </Button>
        </div>
      }
      flush
    >
      <div className="border-border/40 flex flex-wrap items-center gap-2 border-b px-3.5 py-2">
        <label className="relative min-w-0 flex-1 sm:max-w-xs">
          <span className="sr-only">Search new models</span>
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3 -translate-y-1/2"
            strokeWidth={1.8}
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search discovered models"
            className="h-7 pointer-coarse:min-h-11 rounded-full pl-7 text-xs pointer-coarse:text-base"
          />
        </label>
        <span className="text-muted-foreground text-xs tabular-nums">
          {loading
            ? "Checking…"
            : `${models.length} waiting${search ? ` of ${updated}` : ""}`}
        </span>
        {models.length > 6 && (
          <button
            type="button"
            onClick={() => setShowAll((value) => !value)}
            className="text-muted-foreground hover:text-foreground text-xs font-medium"
          >
            {showAll ? "Show less" : `Show all ${models.length}`}
          </button>
        )}
      </div>

      {error ? (
        <div className="flex items-center gap-2 px-3.5 py-3 text-xs">
          <p className="text-destructive min-w-0 flex-1">{error.message}</p>
          <Button
            variant="outline"
            size="sm"
            className="h-7 pointer-coarse:min-h-11 rounded-full px-2 text-xs"
            onClick={onCheck}
          >
            Try again
          </Button>
        </div>
      ) : loading ? (
        <div className="divide-border/40 divide-y">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="bg-muted/20 h-12 animate-pulse"
              aria-hidden
            />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <p className="text-muted-foreground px-3.5 py-5 text-center text-xs">
          {models.length
            ? "No discovered model matches this search."
            : "No new models from GPU Router or MartLLM."}
        </p>
      ) : (
        <div className="divide-border/40 divide-y">
          {visible.map((model) => {
            const tier = tiers[model.id] ?? "off"
            return (
              <div
                key={model.id}
                className="flex flex-col gap-2 px-3.5 py-2.5 xl:flex-row xl:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="bg-muted/50 border-border/50 mt-0.5 grid size-8 pointer-coarse:size-11 shrink-0 place-items-center rounded-lg border">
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
                      {model.free && <Chip tone="success">Free</Chip>}
                    </div>
                    <p className="text-muted-foreground mt-0.5 truncate font-mono text-[11.5px]">
                      {model.id}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
                      {moneyPerMillion(model.in)} in /{" "}
                      {moneyPerMillion(model.out)} out
                      {model.context
                        ? ` · ${model.context.toLocaleString()} context`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={Boolean(unlimitedMap[model.id] ?? model.unlimited)}
                    onClick={() =>
                      setUnlimitedMap((current) => ({
                        ...current,
                        [model.id]: !(current[model.id] ?? model.unlimited),
                      }))
                    }
                    className={cn(
                      "focus-visible:ring-ring inline-flex h-7 pointer-coarse:min-h-11 items-center rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2",
                      (unlimitedMap[model.id] ?? model.unlimited)
                        ? "border-success/35 bg-success/12 text-success"
                        : "border-border/60 bg-background text-muted-foreground hover:text-foreground"
                    )}
                    title="Model does not count against usage limits"
                  >
                    {(unlimitedMap[model.id] ?? model.unlimited)
                      ? tier === "free" || model.free
                        ? "Free | Unlimited"
                        : "Unlimited"
                      : "Unlimited"}
                  </button>
                  <AdminSelect
                    value={tier}
                    onValueChange={(v) =>
                      setTiers((current) => ({
                        ...current,
                        [model.id]: v as Tier,
                      }))
                    }
                    options={TIERS.map((option) => ({
                      value: option,
                      label: TIER_LABEL[option],
                    }))}
                    aria-label={`Plan for ${model.name}`}
                    className="h-7 pointer-coarse:min-h-11 w-auto rounded-full px-2.5 text-xs"
                  />
                  <Button
                    size="sm"
                    className="h-7 pointer-coarse:min-h-11 rounded-full px-2.5 text-xs"
                    onClick={() =>
                      void onApprove(
                        model,
                        tier,
                        Boolean(unlimitedMap[model.id] ?? model.unlimited)
                      )
                    }
                    disabled={busy}
                  >
                    {busy && <Loader2 className="size-3 animate-spin" />}
                    <Check className="size-3" strokeWidth={2} />
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive h-7 pointer-coarse:min-h-11 rounded-full px-2 text-xs"
                    onClick={() => void onDismiss(model)}
                    disabled={busy}
                    aria-label={`Dismiss ${model.name}`}
                  >
                    <X className="size-3" strokeWidth={2} />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="border-border/40 text-muted-foreground flex items-center gap-1.5 border-t px-3.5 py-2 text-xs">
        <Download className="size-3" strokeWidth={1.8} />
        Approval sets the plan tier and adds the model to Orlon.
      </div>
    </Panel>
  )
}

export default function ModelsPage() {
  const { can } = useAdminPermissions()
  const canView = can("models.view")
  const canManage = can("models.manage")
  const config = useAdminConfig(canView)
  const newModels = useAdminNewModels(canManage)
  const action = useAdminAction()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<"all" | Tier | "removed">("all")
  const [editing, setEditing] = useState<AdminModel | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState<Error | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const filterModel = (model: AdminModel) => {
    const raw = config.data
    if (!raw) return false
    const removed = isRemoved(model, raw.config)
    if (filter === "removed" && !removed) return false
    if (filter !== "removed" && removed) return false
    if (
      filter !== "all" &&
      filter !== "removed" &&
      tierOf(model, raw.config) !== filter
    ) {
      return false
    }
    const query = search.trim().toLowerCase()
    if (!query) return true
    return `${model.name} ${model.id} ${model.provider ?? ""}`
      .toLowerCase()
      .includes(query)
  }

  const models = useMemo(() => {
    const raw = config.data
    if (!raw) return []
    return raw.models
      .filter(filterModel)
      .sort((a, b) => a.name.localeCompare(b.name))
    // filterModel closes over config/filter/search, all listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.data, filter, search])

  const counts = useMemo(() => {
    const raw = config.data
    if (!raw) return { live: 0, off: 0, removed: 0 }
    let live = 0
    let off = 0
    let removed = 0
    for (const model of raw.models) {
      if (isRemoved(model, raw.config)) removed += 1
      else if (tierOf(model, raw.config) === "off") off += 1
      else live += 1
    }
    return { live, off, removed }
  }, [config.data])

  const update = async (next: AdminConfig["config"]) => {
    const base = config.data?.config ?? {}
    await action.mutateAsync({ path: "/config", body: { ...base, ...next } })
  }

  const setTier = async (model: AdminModel, tier: Tier) => {
    const base = config.data?.config ?? {}
    const next = { ...(base.models ?? {}) }
    if (tier === model.defaultTier) delete next[model.id]
    else next[model.id] = tier
    try {
      await update({ ...base, models: next })
      setMessage(`${model.name} moved to ${TIER_LABEL[tier]}.`)
    } catch {
      // The action error is rendered below.
    }
  }

  const remove = async (model: AdminModel) => {
    const base = config.data?.config ?? {}
    await update({
      ...base,
      removed: [...new Set([...(base.removed ?? []), model.id])],
    })
    setMessage(`${model.name} removed. Restore it from the Removed filter.`)
  }

  const restore = async (model: AdminModel) => {
    const base = config.data?.config ?? {}
    try {
      await update({
        ...base,
        removed: (base.removed ?? []).filter((id) => id !== model.id),
      })
      setMessage(`${model.name} restored.`)
    } catch {
      // The action error is rendered below.
    }
  }

  const refreshCatalog = async () => {
    setChecking(true)
    setCheckError(null)
    try {
      const data = await adminFetch<AdminNewModels>("/models/new?refresh=1")
      queryClient.setQueryData(["admin", "models-new"], data)
      setMessage(
        data.models.length
          ? `${data.models.length} model${data.models.length === 1 ? "" : "s"} waiting for review.`
          : "No new public models right now."
      )
    } catch (error) {
      setCheckError(
        error instanceof Error
          ? error
          : new Error("Could not refresh the gateway catalog.")
      )
    } finally {
      setChecking(false)
    }
  }

  const approve = async (model: AdminNewModel, tier: string, unlimited = false) => {
    try {
      await action.mutateAsync({
        path: "/models/approve",
        body: { id: model.id, tier, unlimited },
      })
      setMessage(
        `${model.name} approved for ${TIER_LABEL[tier as Tier] ?? tier}${unlimited ? " (Unlimited)" : ""}.`
      )
    } catch {
      // The action error is rendered below.
    }
  }

  const toggleUnlimited = async (model: AdminModel) => {
    const base = config.data?.config ?? {}
    const current = new Set(base.unlimited ?? [])
    const nextUnlimited = !isUnlimited(model, base)
    if (nextUnlimited) current.add(model.id)
    else current.delete(model.id)
    const nextList = [...current]
    const previous = queryClient.getQueryData<AdminConfig>(["admin", "config"])
    queryClient.setQueryData<AdminConfig>(["admin", "config"], (old) =>
      old
        ? {
            ...old,
            config: { ...(old.config ?? {}), unlimited: nextList },
          }
        : old
    )
    try {
      await update({ ...base, unlimited: nextList })
      setMessage(
        nextUnlimited
          ? `${model.name} marked Unlimited (excluded from usage limits).`
          : `${model.name} now counts toward usage limits.`
      )
    } catch {
      if (previous) {
        queryClient.setQueryData(["admin", "config"], previous)
      }
    }
  }

  const dismiss = async (model: AdminNewModel) => {
    try {
      await action.mutateAsync({
        path: "/models/dismiss",
        body: { id: model.id },
      })
      setMessage(`${model.name} dismissed.`)
    } catch {
      // The action error is rendered below.
    }
  }

  if (!canView) {
    return (
      <SectionLocked
        title="Models"
        detail="Ask the owner to add Models to your admin access. Viewing is enough to see the catalogue; managing is needed to change it."
      />
    )
  }

  return (
    <div className="space-y-4">
      <PageHead
        title="Models"
        description="What people can use, which plan it belongs to, and what it costs."
      >
        <div className="flex items-center gap-1.5 text-xs">
          <Chip>{counts.live} live</Chip>
          <Chip tone={counts.off ? "warning" : "default"}>
            {counts.off} off
          </Chip>
          <Chip>{counts.removed} removed</Chip>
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
          onValueChange={(v) => setFilter(v as typeof filter)}
          options={[
            { value: "all", label: "All models" },
            { value: "free", label: "Free" },
            { value: "go", label: "Go" },
            { value: "plus", label: "Plus" },
            { value: "pro", label: "Pro" },
            { value: "off", label: "Turned off" },
            { value: "removed", label: "Removed" },
          ]}
          className="w-auto rounded-full px-3 text-xs"
          aria-label="Filter models"
        />
        <p className="text-muted-foreground ml-auto text-xs">
          {config.data ? `${models.length} shown` : "Loading"}
        </p>
      </div>

      {canManage && (
        <PendingModels
          data={newModels.data}
          loading={newModels.isPending}
          checking={checking}
          error={newModels.isError ? (newModels.error as Error) : checkError}
          onCheck={refreshCatalog}
          onApprove={approve}
          onDismiss={dismiss}
          busy={action.isPending}
        />
      )}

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

      {config.isPending ? (
        <AdminSkeleton rows={5} />
      ) : config.isError || !config.data ? (
        <AdminQueryError
          error={config.error}
          onRetry={() => config.refetch()}
        />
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
              const removed = isRemoved(model, config.data.config)
              const tier = tierOf(model, config.data.config)
              const unlimited = isUnlimited(model, config.data.config)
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
                        {unlimited && !removed && (
                          <Chip tone="success">
                            {tier === "free" || model.free
                              ? "Free | Unlimited"
                              : "Unlimited"}
                          </Chip>
                        )}
                        {tier === "off" && !removed && (
                          <Chip tone="warning">Off</Chip>
                        )}
                      </div>
                      <p className="text-muted-foreground mt-0.5 truncate font-mono text-[11.5px]">
                        {model.id}
                      </p>
                    </div>
                  </div>
                  <div className="text-muted-foreground flex shrink-0 flex-wrap items-center gap-2 text-xs tabular-nums">
                    <span title="Input / output per million tokens">
                      {moneyPerMillion(model.in)} / {moneyPerMillion(model.out)}
                    </span>
                    {!canManage ? (
                      <Chip>{removed ? "Removed" : TIER_LABEL[tier]}</Chip>
                    ) : removed ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 pointer-coarse:min-h-11 rounded-full px-2.5 text-xs"
                        onClick={() => restore(model)}
                        disabled={action.isPending}
                      >
                        Restore
                      </Button>
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-pressed={unlimited}
                          disabled={action.isPending}
                          onClick={() => void toggleUnlimited(model)}
                          title="Exclude this model from usage limits"
                          className={cn(
                            "focus-visible:ring-ring inline-flex h-7 pointer-coarse:min-h-11 items-center rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 disabled:opacity-50",
                            unlimited
                              ? "border-success/35 bg-success/12 text-success"
                              : "border-border/60 bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {unlimited ? "Unlimited" : "Standard"}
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
                          className="h-7 pointer-coarse:min-h-11 w-auto rounded-full px-2.5 text-xs"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 pointer-coarse:min-h-11 rounded-full px-2.5 text-xs"
                          onClick={() => setEditing(model)}
                          disabled={action.isPending}
                        >
                          Edit
                        </Button>
                        <AdminConfirm
                          title="Remove this model?"
                          description={
                            <p>
                              <strong>{model.name}</strong> will disappear from
                              the model selector. You can restore it from the
                              Removed filter.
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
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <p className="text-muted-foreground text-xs leading-4">
        New models come from GPU Router and MartLLM; each row shows the API
        that serves it. Approvals take effect immediately.
        {!canManage &&
          " Your access is view-only; ask the owner to add model management."}
      </p>

      {editing && (
        <ModelEditDialog
          key={editing.id}
          model={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
