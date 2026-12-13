"use client"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { create3dApi, saveFile } from "@/lib/create3d/api"
import type { ChatModel3d } from "@/lib/create3d/chat"
import type { ExportKind, Viewport } from "@/lib/create3d/engine"
import { stageInlineModelForCreator } from "@/lib/create3d/inspect"
import type { Part } from "@/lib/create3d/types"
import { ArrowUpRight, Box, Loader2 } from "lucide-react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

const Stage = dynamic(
  () => import("@/app/(app)/create/3d/stage").then((m) => m.Stage),
  { ssr: false }
)

export function InlineModel3D({ model }: { model: ChatModel3d }) {
  const router = useRouter()
  const viewport = useRef<Viewport | null>(null)
  const [parts, setParts] = useState<Part[] | null>(
    model.parts?.length ? model.parts : null
  )
  const [name, setName] = useState(model.name)
  const [loading, setLoading] = useState(Boolean(model.id && !model.parts?.length))
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (model.parts?.length) {
      setParts(model.parts)
      setName(model.name)
      setLoading(false)
      setError(null)
      return
    }
    if (!model.id) return
    let cancelled = false
    setLoading(true)
    setError(null)
    create3dApi
      .open(model.id)
      .then((item) => {
        if (cancelled) return
        setParts(item.parts)
        if (item.name) setName(item.name)
        setLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err instanceof Error ? err.message : "Couldn't load the 3D scene."
        )
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [model.id, model.name, model.parts])

  useEffect(() => {
    const v = viewport.current
    if (!v || !parts?.length) return
    v.showParts(parts, true)
    v.present(3000)
  }, [parts])

  const onReady = useCallback(
    (v: Viewport | null) => {
      viewport.current = v
      if (v && parts?.length) {
        v.showParts(parts, true)
        v.present(3000)
      }
    },
    [parts]
  )

  const handleExport = async (kind: ExportKind) => {
    const v = viewport.current
    if (!v || exporting) return
    setExporting(true)
    try {
      const blob = await v.export(kind)
      saveFile(blob, kind, name || "orlon-model")
    } catch {
      toast({ title: "Couldn't export that model.", status: "error" })
    } finally {
      setExporting(false)
    }
  }

  const openInCreator = () => {
    if (model.id) {
      router.push(`/create/3d?id=${encodeURIComponent(model.id)}`)
      return
    }
    if (parts?.length) {
      stageInlineModelForCreator({ name, parts })
      router.push("/create/3d?inline=1")
    }
  }

  const partCount = parts?.length ?? model.partCount

  return (
    <div className="bg-card/65 border-border/75 my-2.5 overflow-hidden rounded-2xl border shadow-xs">
      <div className="border-border/60 flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="bg-primary/10 text-primary grid size-7 shrink-0 place-items-center rounded-lg">
            <Box className="size-3.5" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="text-muted-foreground text-[11px]">
              {partCount ? `${partCount} part${partCount === 1 ? "" : "s"} · ` : ""}
              Interactive 3D · Explode &amp; STL ready
            </p>
          </div>
        </div>
        {(model.id || parts?.length) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openInCreator}
            className="min-h-7.5 gap-1 rounded-full px-2.5 text-xs pointer-coarse:min-h-11"
          >
            <span>Open in 3D Studio</span>
            <ArrowUpRight className="size-3.5" strokeWidth={1.8} />
          </Button>
        )}
      </div>

      {error ? (
        <div className="text-muted-foreground flex items-center justify-between gap-3 px-3.5 py-4 text-xs">
          <span>{error}</span>
          {model.id && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={openInCreator}
              className="min-h-7 rounded-full text-xs pointer-coarse:min-h-11"
            >
              Open studio
            </Button>
          )}
        </div>
      ) : (
        <Stage
          className="h-[300px] w-full rounded-none border-0 sm:h-[340px]"
          onReady={onReady}
          onExport={handleExport}
          canExport={Boolean(parts?.length) && !loading}
          exporting={exporting}
          expanded={expanded}
          onExpand={setExpanded}
          hasModel={Boolean(parts?.length)}
          parts={parts ?? undefined}
          placeholder={loading}
          overlay={
            loading ? (
              <div className="bg-popover/80 border-border/60 absolute top-3 left-3 flex items-center gap-2 rounded-full border px-3 py-1 text-xs backdrop-blur-md">
                <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
                <span>Loading 3D scene…</span>
              </div>
            ) : undefined
          }
        />
      )}
    </div>
  )
}
