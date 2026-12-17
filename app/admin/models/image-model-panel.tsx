"use client"

import { AdminQueryError } from "@/app/admin/admin-state"
import { AdminSelect, Chip, Panel } from "@/app/admin/admin-ui"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { adminFetch } from "@/lib/admin/client"
import type {
  ImageModelProvider,
  OrlonImageModelConfig,
} from "@/lib/admin/image-model-store"
import type { MartLLMImageCatalogEntry } from "@/lib/martllm"
import { cn } from "@/lib/utils"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ImageIcon, Loader2, RefreshCw, Search } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"

type ImageModelResponse = {
  config: OrlonImageModelConfig
  martllmKeyConfigured: boolean
  models: MartLLMImageCatalogEntry[]
  catalogError?: string
}

function formatImagePrice(entry: MartLLMImageCatalogEntry): string {
  const usd = entry.offerUsd ?? entry.listUsd
  if (usd === undefined) return ""
  if (usd === 0) return "Free"
  return `$${usd < 0.01 ? usd.toFixed(4) : usd.toFixed(3)}/img`
}

export function ImageModelPanel({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)

  const query = useQuery<ImageModelResponse>({
    queryKey: ["admin", "image-model"],
    queryFn: () => adminFetch<ImageModelResponse>("/image-model"),
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const refreshCatalog = async () => {
    if (refreshing || query.isFetching) return
    setMessage(null)
    setRefreshing(true)
    try {
      const fresh = await adminFetch<ImageModelResponse>("/image-model?refresh=1")
      queryClient.setQueryData(["admin", "image-model"], fresh)
    } catch {
      void query.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  const [provider, setProvider] = useState<ImageModelProvider>("default")
  const [generateModel, setGenerateModel] = useState("")
  const [editModel, setEditModel] = useState("")
  const [fallbackToDefault, setFallbackToDefault] = useState(true)
  const [filter, setFilter] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const [syncedAt, setSyncedAt] = useState<number | null>(null)

  const serverConfig = query.data?.config
  useEffect(() => {
    if (!serverConfig) return
    if (syncedAt === serverConfig.updatedAt && syncedAt !== null) return
    setProvider(serverConfig.provider)
    setGenerateModel(serverConfig.generateModel ?? "")
    setEditModel(serverConfig.editModel ?? "")
    setFallbackToDefault(serverConfig.fallbackToDefault)
    setSyncedAt(serverConfig.updatedAt)
  }, [serverConfig, syncedAt])

  const models = useMemo(() => query.data?.models ?? [], [query.data])
  const genModels = useMemo(
    () => models.filter((m) => m.supportsGenerate),
    [models]
  )
  const editModels = useMemo(
    () => models.filter((m) => m.supportsEdit),
    [models]
  )

  const searchLower = filter.trim().toLowerCase()
  const filteredGen = useMemo(() => {
    if (!searchLower) return genModels
    return genModels.filter((m) =>
      `${m.name} ${m.catalogId} ${m.ownedBy ?? ""}`
        .toLowerCase()
        .includes(searchLower)
    )
  }, [genModels, searchLower])

  const filteredEdit = useMemo(() => {
    if (!searchLower) return editModels
    return editModels.filter((m) =>
      `${m.name} ${m.catalogId} ${m.ownedBy ?? ""}`
        .toLowerCase()
        .includes(searchLower)
    )
  }, [editModels, searchLower])

  const genOptions = useMemo(() => {
    const items = filteredGen.map((m) => {
      const price = formatImagePrice(m)
      return {
        value: m.catalogId,
        label: `${m.name}${m.ownedBy ? ` · ${m.ownedBy}` : ""}${m.nsfw ? " [NSFW]" : ""}${price ? ` (${price})` : ""}`,
      }
    })
    if (
      generateModel &&
      !items.some((item) => item.value === generateModel)
    ) {
      const matched = genModels.find((m) => m.catalogId === generateModel)
      const knownName =
        matched?.name ??
        (serverConfig?.generateModel === generateModel
          ? serverConfig.generateModelName
          : undefined)
      items.unshift({
        value: generateModel,
        label: knownName ? `${knownName} (${generateModel})` : generateModel,
      })
    }
    return items
  }, [filteredGen, genModels, generateModel, serverConfig?.generateModel, serverConfig?.generateModelName])

  const editOptions = useMemo(() => {
    const items = [
      { value: "", label: "Use Orlon default / Workers AI for edits" },
      ...filteredEdit.map((m) => {
        const price = formatImagePrice(m)
        return {
          value: m.catalogId,
          label: `${m.name}${m.ownedBy ? ` · ${m.ownedBy}` : ""}${m.nsfw ? " [NSFW]" : ""}${price ? ` (${price})` : ""}`,
        }
      }),
    ]
    if (editModel && !items.some((item) => item.value === editModel)) {
      const matched = editModels.find((m) => m.catalogId === editModel)
      const knownName =
        matched?.name ??
        (serverConfig?.editModel === editModel
          ? serverConfig.editModelName
          : undefined)
      items.splice(1, 0, {
        value: editModel,
        label: knownName ? `${knownName} (${editModel})` : editModel,
      })
    }
    return items
  }, [filteredEdit, editModels, editModel, serverConfig?.editModel, serverConfig?.editModelName])

  const save = useMutation({
    mutationFn: () => {
      const pickedGen = genModels.find((m) => m.catalogId === generateModel)
      const pickedEdit = editModels.find((m) => m.catalogId === editModel)
      return adminFetch<{ ok: boolean; config: OrlonImageModelConfig }>(
        "/image-model",
        {
          method: "POST",
          body: {
            provider,
            generateModel: provider === "martllm" ? generateModel : undefined,
            generateModelName:
              provider === "martllm"
                ? pickedGen?.name ?? serverConfig?.generateModelName
                : undefined,
            editModel:
              provider === "martllm" && editModel ? editModel : undefined,
            editModelName:
              provider === "martllm" && editModel
                ? pickedEdit?.name ?? serverConfig?.editModelName
                : undefined,
            fallbackToDefault,
          },
        }
      )
    },
    onSuccess: (data) => {
      setSyncedAt(data.config.updatedAt)
      setMessage(
        data.config.provider === "martllm"
          ? `Image generation now uses ${data.config.generateModelName || data.config.generateModel} via MartLLM.`
          : data.config.provider === "workers-ai"
            ? "Image generation now uses Cloudflare Workers AI (FLUX.2)."
            : "Image generation restored to Orlon default."
      )
      void queryClient.invalidateQueries({ queryKey: ["admin", "image-model"] })
    },
  })

  const activeLabel =
    serverConfig?.provider === "martllm"
      ? serverConfig.generateModelName || serverConfig.generateModel || "MartLLM"
      : serverConfig?.provider === "workers-ai"
        ? "Workers AI · FLUX.2"
        : "Orlon default"

  return (
    <Panel
      title="Image generation model"
      hint="Choose the underlying model used for Orlon Chat Create Image, Art Canvas, and Orlon Code image generation."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={serverConfig?.provider === "martllm" ? "success" : "default"}>
            <ImageIcon className="mr-1 size-3" strokeWidth={1.8} />
            {activeLabel}
          </Chip>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={refreshing || query.isFetching}
            onClick={() => void refreshCatalog()}
            className="h-8 rounded-full px-3 text-xs pointer-coarse:min-h-11"
          >
            <RefreshCw
              className={cn(
                "size-3.5",
                (refreshing || query.isFetching) && "animate-spin"
              )}
              strokeWidth={1.8}
            />
            Fetch MartLLM models
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {query.isError && (
          <AdminQueryError
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-xs">
            <span className="text-muted-foreground">Image engine</span>
            <AdminSelect
              value={provider}
              onValueChange={(next) => {
                setMessage(null)
                setProvider(next as ImageModelProvider)
              }}
              disabled={!canManage || save.isPending}
              aria-label="Image engine"
              options={[
                { value: "default", label: "Orlon default (primary + FLUX.2 fallback)" },
                {
                  value: "martllm",
                  label: `MartLLM image model (${genModels.length} available)`,
                },
                { value: "workers-ai", label: "Cloudflare Workers AI (FLUX.2 Klein 9B)" },
              ]}
              className="h-9 text-[13px]"
            />
          </label>

          {provider === "martllm" && (
            <label className="grid gap-1.5 text-xs">
              <span className="text-muted-foreground">Filter MartLLM image models</span>
              <div className="relative">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
                  strokeWidth={1.8}
                />
                <Input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder={`Search ${genModels.length} generate / ${editModels.length} edit models…`}
                  className="h-9 pl-8 text-[13px] pointer-coarse:min-h-11"
                />
              </div>
            </label>
          )}
        </div>

        {provider === "martllm" && (
          <>
            {query.data && !query.data.martllmKeyConfigured && (
              <p className="text-warning text-xs leading-5">
                No MartLLM API key is configured yet. Add one in{" "}
                <Link href="/admin/keys" className="underline">
                  Admin → API keys
                </Link>{" "}
                before routing image generation through MartLLM.
              </p>
            )}
            {query.data?.catalogError && (
              <p className="text-destructive text-xs leading-5">
                {query.data.catalogError}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs">
                <span className="text-muted-foreground">
                  Text-to-image model ({filteredGen.length})
                </span>
                <AdminSelect
                  value={generateModel}
                  onValueChange={(next) => {
                    setMessage(null)
                    setGenerateModel(next)
                  }}
                  disabled={
                    !canManage ||
                    save.isPending ||
                    query.isPending ||
                    genOptions.length === 0
                  }
                  placeholder={
                    query.isPending
                      ? "Loading MartLLM image models…"
                      : genOptions.length === 0
                        ? "No models match your filter"
                        : "Select a MartLLM image model"
                  }
                  aria-label="Text-to-image model"
                  options={genOptions}
                  className="h-9 text-[13px]"
                />
              </label>

              <label className="grid gap-1.5 text-xs">
                <span className="text-muted-foreground">
                  Image-edit model (optional · {filteredEdit.length})
                </span>
                <AdminSelect
                  value={editModel}
                  onValueChange={(next) => {
                    setMessage(null)
                    setEditModel(next)
                  }}
                  disabled={!canManage || save.isPending || query.isPending}
                  aria-label="Image-edit model"
                  options={editOptions}
                  className="h-9 text-[13px]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/50 px-3 py-2.5">
              <div>
                <p className="text-xs font-medium">Fall back to Orlon default</p>
                <p className="text-muted-foreground text-[11.5px]">
                  If MartLLM fails or times out, automatically generate with Orlon’s built-in image service.
                </p>
              </div>
              <Switch
                checked={fallbackToDefault}
                onCheckedChange={(checked) => {
                  setMessage(null)
                  setFallbackToDefault(checked)
                }}
                disabled={!canManage || save.isPending}
                aria-label="Fall back to Orlon default if MartLLM fails"
              />
            </div>
          </>
        )}

        {canManage && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-full px-3.5 text-xs pointer-coarse:min-h-11"
              disabled={
                save.isPending ||
                query.isError ||
                (provider === "martllm" && !generateModel)
              }
              onClick={() => {
                setMessage(null)
                save.mutate()
              }}
            >
              {save.isPending && <Loader2 className="size-3.5 animate-spin" />}
              Save image model
            </Button>
            {message && (
              <span className="text-muted-foreground text-xs">{message}</span>
            )}
            {save.isError && (
              <span role="alert" className="text-destructive text-xs">
                {save.error instanceof Error
                  ? save.error.message
                  : "Couldn’t save image model."}
              </span>
            )}
          </div>
        )}
      </div>
    </Panel>
  )
}
