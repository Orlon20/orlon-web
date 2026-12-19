"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
import { ImageModelPanel } from "./image-model-panel"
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
  clampWeight,
  estimatedChargeLabel,
  formatMoneyPerMillion,
  formatPriceInput,
  formatWeight,
  modelPriceIn,
  modelPriceOut,
  sourceApiOf,
  PlanFit,
  UsageWeightControl,
} from "@/app/admin/model-weight-ui"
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
  AdminPromoModel,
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

type Tier = "free" | "plus" | "pro" | "off"
const TIERS: Tier[] = ["free", "plus", "pro", "off"]
const TIER_LABEL: Record<Tier, string> = {
  off: "Off",
  free: "Free",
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

function isGatewayPending(model: AdminNewModel) {
  return (
    model.id.startsWith("martllm:") ||
    model.id.startsWith("gpurouter:") ||
    model.id.startsWith("tokenrouter:")
  )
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
  const [input, setInput] = useState(formatPriceInput(modelPriceIn(model)))
  const [output, setOutput] = useState(formatPriceInput(modelPriceOut(model)))
  const [vision, setVision] = useState(Boolean(model.vision))
  const [reasoning, setReasoning] = useState(Boolean(model.reasoning))

  const isGateway =
    model.id.startsWith("martllm:") ||
    model.id.startsWith("gpurouter:") ||
    model.id.startsWith("tokenrouter:")

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (action.isPending) return
    const inNum = input.trim() !== "" ? Number(input) : NaN
    const outNum = output.trim() !== "" ? Number(output) : NaN
    try {
      await action.mutateAsync({
        path: "/models/edit",
        body: {
          id: model.id,
          name: name.trim(),
          description: description.trim(),
          ...(Number.isFinite(inNum) && inNum >= 0
            ? { in: inNum / 1_000_000 }
            : !isGateway
              ? { in: 0 }
              : {}),
          ...(Number.isFinite(outNum) && outNum >= 0
            ? { out: outNum / 1_000_000 }
            : !isGateway
              ? { out: 0 }
              : {}),
          vision,
          reasoning,
        },
      })
      onClose()
    } catch {
      // Action error is rendered in the dialog footer.
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !action.isPending && onClose()}>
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
                step="any"
                placeholder={isGateway ? "Optional" : undefined}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                className="h-8 pointer-coarse:min-h-11 text-[12px] pointer-coarse:text-base"
                required={!isGateway}
              />
            </label>
            <label className="grid gap-1.5 text-xs">
              <span className="text-muted-foreground">Output $ / 1M</span>
              <Input
                type="number"
                min="0"
                step="any"
                placeholder={isGateway ? "Optional" : undefined}
                value={output}
                onChange={(event) => setOutput(event.target.value)}
                className="h-8 pointer-coarse:min-h-11 text-[12px] pointer-coarse:text-base"
                required={!isGateway}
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
              Company: {model.provider || "—"} · {sourceApiOf(model)}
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
              disabled={action.isPending}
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
  onApprove: (
    model: AdminNewModel,
    tier: string,
    unlimited: boolean,
    opts?: { usageWeight?: number; inPerToken?: number; outPerToken?: number }
  ) => Promise<void>
  onDismiss: (model: AdminNewModel) => Promise<void>
  busy: boolean
}) {
  const [search, setSearch] = useState("")
  const [providerFilter, setProviderFilter] = useState<string>("all")
  const [freeOnly, setFreeOnly] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [tiers, setTiers] = useState<Record<string, Tier>>({})
  const [unlimitedMap, setUnlimitedMap] = useState<Record<string, boolean>>({})
  const [weightDrafts, setWeightDrafts] = useState<Record<string, string>>({})
  const [inDrafts, setInDrafts] = useState<Record<string, string>>({})
  const [outDrafts, setOutDrafts] = useState<Record<string, string>>({})

  const providerCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const m of data?.models ?? []) {
      const api = sourceApiOf(m)
      counts.set(api, (counts.get(api) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [data])

  const freeCount = useMemo(
    () => (data?.models ?? []).filter((m) => m.free).length,
    [data]
  )

  const models = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (data?.models ?? []).filter((model) => {
      if (freeOnly && !model.free) {
        return false
      }
      if (providerFilter !== "all" && sourceApiOf(model) !== providerFilter) {
        return false
      }
      if (!query) return true
      return `${model.name} ${model.id} ${sourceApiOf(model)}`
        .toLowerCase()
        .includes(query)
    })
  }, [data, providerFilter, freeOnly, search])

  const limit = showAll ? models.length : 12
  const visible = models.slice(0, limit)
  const totalWaiting = data?.models.length ?? 0

  return (
    <Panel
      title="New models"
      hint="Model adder — live OpenRouter, GPU Router, MartLLM, TokenRouter, and configured provider models available to review and price"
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
      <div className="border-border/40 space-y-2 border-b px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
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
              : `${models.length} waiting${providerFilter !== "all" || freeOnly || search ? ` (${totalWaiting} total)` : ""}`}
          </span>
          {freeCount > 0 && (
            <button
              type="button"
              aria-pressed={freeOnly}
              onClick={() => {
                setFreeOnly((value) => !value)
                setShowAll(false)
              }}
              className={cn(
                "inline-flex h-6 items-center rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                freeOnly
                  ? "border-success/40 bg-success/12 text-success"
                  : "border-border/60 bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              Free ({freeCount})
            </button>
          )}
          {models.length > 12 && (
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="text-muted-foreground hover:text-foreground text-xs font-medium"
            >
              {showAll ? "Show less" : `Show all ${models.length}`}
            </button>
          )}
        </div>
        {providerCounts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setProviderFilter("all")
                setShowAll(false)
              }}
              className={cn(
                "inline-flex h-6 items-center rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                providerFilter === "all"
                  ? "border-foreground/30 bg-foreground text-background"
                  : "border-border/60 bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              All ({totalWaiting})
            </button>
            {providerCounts.map(([api, count]) => (
              <button
                key={api}
                type="button"
                onClick={() => {
                  setProviderFilter(api)
                  setShowAll(false)
                }}
                className={cn(
                  "inline-flex h-6 items-center rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                  providerFilter === api
                    ? "border-foreground/30 bg-foreground text-background"
                    : "border-border/60 bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                {api.replace(/^via\s+/, "")} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      {data?.gatewayErrors && data.gatewayErrors.length > 0 && (
        <div
          role="status"
          className="border-warning/35 bg-warning/10 text-warning border-b px-3.5 py-2 text-xs"
        >
          Some catalog providers could not be loaded: {data.gatewayErrors.join(" · ")}
        </div>
      )}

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
          {totalWaiting
            ? "No discovered model matches this filter."
            : "No new models from OpenRouter, GPU Router, MartLLM, TokenRouter, or configured providers."}
        </p>
      ) : (
        <div className="divide-border/40 divide-y">
          {visible.map((model) => {
            const tier =
              tiers[model.id] ??
              (model.defaultTier as Tier | undefined) ??
              "free"
            const pin = modelPriceIn(model)
            const pout = modelPriceOut(model)
            const weightRaw = weightDrafts[model.id]
            const weightParsed =
              weightRaw !== undefined ? Number(weightRaw) : NaN
            const weightVal = Number.isFinite(weightParsed)
              ? clampWeight(weightParsed)
              : 1
            const gateway = isGatewayPending(model)
            const editablePrice =
              gateway ||
              (typeof model.provider === "string" && model.provider.toLowerCase() !== "openrouter") ||
              model.priceUnknown === true ||
              pin === undefined ||
              pout === undefined
            const inStr = inDrafts[model.id]
            const outStr = outDrafts[model.id]
            const effectiveIn =
              inStr !== undefined && inStr.trim() !== "" && Number.isFinite(Number(inStr))
                ? Math.max(0, Number(inStr)) / 1_000_000
                : pin
            const effectiveOut =
              outStr !== undefined && outStr.trim() !== "" && Number.isFinite(Number(outStr))
                ? Math.max(0, Number(outStr)) / 1_000_000
                : pout
            const needsPrice =
              effectiveIn === undefined || effectiveOut === undefined

            return (
              <div
                key={model.id}
                className="flex flex-col gap-2.5 px-3.5 py-2.5 xl:flex-row xl:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3 xl:min-w-56 xl:basis-56">
                  <div className="bg-muted/50 border-border/50 mt-0.5 grid size-8 pointer-coarse:size-11 shrink-0 place-items-center rounded-lg border">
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
                      {model.free && <Chip tone="success">Free</Chip>}
                      {needsPrice && <Chip tone="warning">Needs price</Chip>}
                    </div>
                    <p
                      className="text-muted-foreground mt-0.5 min-w-0 truncate font-mono text-[11.5px]"
                      title={model.id}
                    >
                      {model.id}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
                      <span className="bg-muted/45 border-border/50 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-medium">
                        <span>In: {formatMoneyPerMillion(effectiveIn)}/1M</span>
                        <span className="text-muted-foreground">·</span>
                        <span>Out: {formatMoneyPerMillion(effectiveOut)}/1M</span>
                      </span>
                      {weightVal !== 1 && (
                        <span className="text-muted-foreground">
                          {estimatedChargeLabel(
                            {
                              in: effectiveIn,
                              out: effectiveOut,
                              unlimited: Boolean(unlimitedMap[model.id] ?? model.unlimited),
                            },
                            weightVal
                          )}
                        </span>
                      )}
                      {model.context ? (
                        <span className="text-muted-foreground">
                          {model.context.toLocaleString()} ctx
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 xl:flex-none">
                  {editablePrice && (
                    <div
                      className="border-border/60 bg-background flex h-7 pointer-coarse:min-h-11 items-center gap-1 rounded-full border px-2 text-[11px] tabular-nums"
                      title="Input / Output USD per 1M tokens"
                    >
                      <span className="text-muted-foreground">In $</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="—"
                        aria-label={`Input $/1M for ${model.name}`}
                        value={inStr ?? formatPriceInput(pin)}
                        onChange={(e) =>
                          setInDrafts((prev) => ({
                            ...prev,
                            [model.id]: e.target.value,
                          }))
                        }
                        className="text-foreground w-12 bg-transparent text-right outline-none"
                      />
                      <span className="text-muted-foreground/60">/</span>
                      <span className="text-muted-foreground">Out $</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="—"
                        aria-label={`Output $/1M for ${model.name}`}
                        value={outStr ?? formatPriceInput(pout)}
                        onChange={(e) =>
                          setOutDrafts((prev) => ({
                            ...prev,
                            [model.id]: e.target.value,
                          }))
                        }
                        className="text-foreground w-12 bg-transparent text-right outline-none"
                      />
                    </div>
                  )}
                  <div
                    className="border-border/60 bg-background flex h-7 pointer-coarse:min-h-11 items-center gap-1 rounded-full border px-2 text-xs tabular-nums"
                    title="Chat usage rate (0.01× to 500×)"
                  >
                    <input
                      type="number"
                      min="0.01"
                      max="500"
                      step="0.01"
                      aria-label={`Multiplier for ${model.name}`}
                      value={weightRaw ?? "1"}
                      onChange={(e) =>
                        setWeightDrafts((prev) => ({
                          ...prev,
                          [model.id]: e.target.value,
                        }))
                      }
                      className="text-foreground w-10 bg-transparent text-right text-xs outline-none"
                    />
                    <span className="text-muted-foreground text-[11px]">×</span>
                  </div>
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
                      : "Standard"}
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
                        Boolean(unlimitedMap[model.id] ?? model.unlimited),
                        {
                          ...(weightVal !== 1 ? { usageWeight: weightVal } : {}),
                          ...(editablePrice && effectiveIn !== undefined
                            ? { inPerToken: effectiveIn }
                            : {}),
                          ...(editablePrice && effectiveOut !== undefined
                            ? { outPerToken: effectiveOut }
                            : {}),
                        }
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
        Approval sets the plan tier, multiplier, and adds the model to Orlon.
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
  const [apiFilter, setApiFilter] = useState<string>("all")
  const [editing, setEditing] = useState<AdminModel | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState<Error | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [draftWeights, setDraftWeights] = useState<Record<string, string>>({})
  const [promoEditing, setPromoEditing] = useState<string | null>(null)
  const [promoError, setPromoError] = useState<string | null>(null)
  const [promoDrafts, setPromoDrafts] = useState<
    Record<string, { name: string; limit: string; windowHours: string }>
  >({})

  const apiOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const model of config.data?.models ?? []) {
      const api = sourceApiOf(model)
      counts.set(api, (counts.get(api) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([api, count]) => ({
        value: api,
        label: `${api.replace(/^via\s+/, "")} (${count})`,
      }))
  }, [config.data])

  const models = useMemo(() => {
    const raw = config.data
    if (!raw) return []
    const query = search.trim().toLowerCase()
    return raw.models
      .filter((model) => {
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
        if (apiFilter !== "all" && sourceApiOf(model) !== apiFilter) {
          return false
        }
        if (!query) return true
        return `${model.name} ${model.id} ${model.provider ?? ""} ${sourceApiOf(model)}`
          .toLowerCase()
          .includes(query)
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [config.data, filter, apiFilter, search])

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
    try {
      await action.mutateAsync({
        path: "/models/tier",
        body: { id: model.id, tier },
      })
      setMessage(`${model.name} moved to ${TIER_LABEL[tier]}.`)
    } catch {
      // The action error is rendered below.
    }
  }

  const setWeight = async (
    model: AdminModel,
    tier: Tier,
    nextWeight: number
  ) => {
    const clamped = clampWeight(nextWeight)
    setDraftWeights((prev) => {
      const copy = { ...prev }
      delete copy[model.id]
      return copy
    })
    const previous = queryClient.getQueryData<AdminConfig>(["admin", "config"])
    queryClient.setQueryData<AdminConfig>(["admin", "config"], (old) =>
      old
        ? {
            ...old,
            models: old.models.map((m) =>
              m.id === model.id ? { ...m, usageWeight: clamped } : m
            ),
            chatWeights: { ...(old.chatWeights ?? {}), [model.id]: clamped },
          }
        : old
    )
    try {
      await action.mutateAsync({
        path: "/models/tier",
        body: { id: model.id, tier, usageWeight: clamped },
      })
      setMessage(`${model.name} multiplier set to ${formatWeight(clamped)}.`)
    } catch {
      if (previous) queryClient.setQueryData(["admin", "config"], previous)
    }
  }

  const remove = async (model: AdminModel) => {
    try {
      await action.mutateAsync({
        path: "/models/remove",
        body: { id: model.id },
      })
      setMessage(`${model.name} removed. Restore it from the Removed filter.`)
    } catch {
      // The action error is rendered below.
    }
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

  const approve = async (
    model: AdminNewModel,
    tier: string,
    unlimited = false,
    opts?: { usageWeight?: number; inPerToken?: number; outPerToken?: number }
  ) => {
    try {
      await action.mutateAsync({
        path: "/models/approve",
        body: {
          id: model.id,
          tier,
          unlimited,
          ...(opts?.usageWeight !== undefined
            ? { usageWeight: opts.usageWeight }
            : {}),
          ...(opts?.inPerToken !== undefined ? { in: opts.inPerToken } : {}),
          ...(opts?.outPerToken !== undefined ? { out: opts.outPerToken } : {}),
        },
      })
      setMessage(
        `${model.name} approved for ${TIER_LABEL[tier as Tier] ?? tier}${unlimited ? " (Unlimited)" : ""}${opts?.usageWeight && opts.usageWeight !== 1 ? ` · ${formatWeight(opts.usageWeight)}` : ""}.`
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
            models: old.models.map((item) =>
              item.id === model.id
                ? { ...item, unlimited: nextUnlimited }
                : item
            ),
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

  const promoWindowLabel = (hours: number) => {
    if (hours >= 24 && hours % 24 === 0) return `${hours / 24}d`
    return `${hours}h`
  }

  const openPromo = (model: AdminModel) => {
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

  const savePromo = async (
    model: AdminModel,
    tier: Tier,
    promo: AdminPromoModel | null
  ) => {
    setPromoError(null)
    try {
      await action.mutateAsync({
        path: "/models/tier",
        body: { id: model.id, tier, promo },
      })
      setPromoEditing(null)
      setMessage(
        promo
          ? `${model.name} now has a promotional allowance of ${promo.limit} requests every ${promoWindowLabel(promo.windowHours)} for Chat and Orlon Code.`
          : `${model.name} now uses the shared daily allowance.`
      )
    } catch (error) {
      setPromoError(
        error instanceof Error
          ? error.message
          : "Could not save promotional usage right now."
      )
    }
  }

  const submitPromo = (model: AdminModel, tier: Tier) => {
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
        description="What people can use, which plan it belongs to, what it costs, and its usage multiplier."
      >
        <div className="flex items-center gap-1.5 text-xs">
          <Chip>{counts.live} live</Chip>
          <Chip tone={counts.off ? "warning" : "default"}>
            {counts.off} off
          </Chip>
          <Chip>{counts.removed} removed</Chip>
        </div>
      </PageHead>

      <ImageModelPanel canManage={canManage} />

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
            { value: "all", label: "All plans" },
            { value: "free", label: "Free" },
            { value: "plus", label: "Plus" },
            { value: "pro", label: "Pro" },
            { value: "off", label: "Turned off" },
            { value: "removed", label: "Removed" },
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
                label: `All providers (${config.data?.models.length ?? 0})`,
              },
              ...apiOptions,
            ]}
            className="w-auto rounded-full px-3 text-xs"
            aria-label="Filter models by provider"
          />
        )}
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
              const currentWeight = clampWeight(
                model.usageWeight ?? config.data.chatWeights?.[model.id] ?? 1
              )
              const draftRaw = draftWeights[model.id]
              const draftParsed = draftRaw !== undefined ? Number(draftRaw) : NaN
              const liveWeight = Number.isFinite(draftParsed)
                ? clampWeight(draftParsed)
                : currentWeight
              const pin = modelPriceIn(model)
              const pout = modelPriceOut(model)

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
                        {model.promo && !removed && (
                          <Chip tone="success">
                            Promo · {model.promo.limit} requests /{" "}
                            {promoWindowLabel(model.promo.windowHours)}
                          </Chip>
                        )}
                      </div>
                      <p
                        className="text-muted-foreground mt-0.5 min-w-0 truncate font-mono text-[11.5px]"
                        title={model.id}
                      >
                        {model.id}
                      </p>
                    </div>
                  </div>
                  <div className="text-muted-foreground flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5 text-xs tabular-nums xl:flex-none">
                    <span title="Base input / output per million tokens">
                      {formatMoneyPerMillion(pin)} / {formatMoneyPerMillion(pout)}
                    </span>
                    <span
                      className="text-foreground/75"
                      title="Estimated weighted usage charge per million tokens"
                    >
                      {estimatedChargeLabel(model, liveWeight, unlimited)}
                    </span>
                    <PlanFit model={model} weight={liveWeight} unlimited={unlimited} plans={config.data?.plans} />
                    {!canManage ? (
                      <Chip>
                        {removed
                          ? "Removed"
                          : `${TIER_LABEL[tier]} · ${formatWeight(currentWeight)}`}
                      </Chip>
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
                      <div className="flex flex-wrap items-center gap-1.5">
                        <UsageWeightControl
                          modelName={model.name}
                          weight={currentWeight}
                          draftValue={draftWeights[model.id]}
                          disabled={action.isPending}
                          unlimited={unlimited}
                          busy={action.isPending}
                          onDraftChange={(v) =>
                            setDraftWeights((prev) => ({
                              ...prev,
                              [model.id]: v,
                            }))
                          }
                          onDraftClear={() =>
                            setDraftWeights((prev) => {
                              const copy = { ...prev }
                              delete copy[model.id]
                              return copy
                            })
                          }
                          onCommit={(nextWeight) =>
                            void setWeight(model, tier, nextWeight)
                          }
                        />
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
                      </div>
                    )}
                  </div>
                  </div>
                  {canManage && !removed && promoEditing === model.id && (
                    <div className="border-border/50 bg-muted/20 flex flex-wrap items-end gap-3 rounded-lg border p-3">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="text-[12px] font-medium">Promotional allowance</p>
                        <p className="text-muted-foreground mt-0.5 text-[11px] leading-4">
                          This model gets its own request meter and reset window
                          instead of using the shared daily allowance. Other
                          models stay on the shared allowance. Applies to both
                          Chat and Orlon Code.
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
                        <Button size="sm" variant="ghost" onClick={() => setPromoEditing(null)}>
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
        Chat and Orlon Code share one model list: plan tier, removal, multiplier,
        price and promotional allowance mirror both places. Orlon Code only adds
        technical eligibility filtering for routes it cannot run.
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
