"use client"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { CameraMode, ExportKind, Viewport } from "@/lib/create3d/engine"
import { isLightTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"
import {
  Download,
  Ellipsis,
  Loader2,
  Maximize2,
  Minimize2,
  Move,
  Rotate3d,
  RotateCcw,
  Scan,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useRef, useState } from "react"

const ICON = { className: "size-[18px]", strokeWidth: 1.8 } as const

export const EXPORTS: { kind: ExportKind; label: string; hint: string }[] = [
  { kind: "glb", label: "GLB", hint: "Colours and materials" },
  { kind: "stl", label: "STL", hint: "Shape only, for 3D printing" },
  { kind: "obj", label: "OBJ", hint: "Shape only, widely supported" },
]

function ToolButton({
  label,
  onClick,
  pressed,
  disabled,
  children,
  className,
}: {
  label: string
  onClick: () => void
  pressed?: boolean
  disabled?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={label}
          aria-pressed={pressed}
          className={cn(
            "text-foreground/75 hover:text-foreground hover:bg-accent focus-visible:ring-ring ease-standard grid size-9 place-items-center rounded-full transition-[background-color,color,scale] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-95 disabled:pointer-events-none disabled:opacity-40",
            pressed && "bg-selected text-foreground",
            className
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * The 3D viewport and its floating toolbar. The engine (three.js) is loaded
 * only when this mounts, so the rest of Orlon never downloads it.
 */
export function Stage({
  onReady,
  onInteract,
  onSelect,
  onExport,
  canExport,
  exporting,
  expanded,
  onExpand,
  overlay,
  hasModel,
  placeholder,
  className,
}: {
  onReady: (viewport: Viewport | null) => void
  onInteract?: () => void
  onSelect?: (indices: number[]) => void
  onExport: (kind: ExportKind) => void
  canExport: boolean
  exporting: boolean
  expanded: boolean
  onExpand: (on: boolean) => void
  overlay?: React.ReactNode
  /** Whether a finished model is on the stage; camera tools need one. */
  hasModel: boolean
  /** Show the faint wireframe stand-in while a first build has no parts yet. */
  placeholder: boolean
  className?: string
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const viewport = useRef<Viewport | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [mode, setMode] = useState<CameraMode>("orbit")
  const [grid, setGrid] = useState(true)
  const [wire, setWire] = useState(false)
  const { resolvedTheme } = useTheme()
  const callbacks = useRef({ onReady, onInteract, onSelect })
  callbacks.current = { onReady, onInteract, onSelect }
  const placeholderOn = useRef(placeholder)
  // The toolbar follows the viewer's own width (the side panel and sidebar
  // decide that, not the window): narrow viewers fold zoom into More.
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setNarrow(el.clientWidth < 460))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    let cancelled = false
    let made: Viewport | null = null
    import("@/lib/create3d/engine")
      .then(({ Viewport }) => {
        if (cancelled || !canvasRef.current || !stageRef.current) return
        try {
          made = new Viewport(canvasRef.current, stageRef.current, {
            onInteract: () => callbacks.current.onInteract?.(),
            onSelect: (i) => callbacks.current.onSelect?.(i),
          })
        } catch {
          setFailed(
            "This browser can't show 3D. Try turning on hardware acceleration."
          )
          return
        }
        viewport.current = made
        made.setPlaceholder(placeholderOn.current)
        callbacks.current.onReady(made)
      })
      .catch(() =>
        setFailed("The 3D viewer couldn't load. Check your connection.")
      )
    return () => {
      cancelled = true
      callbacks.current.onReady(null)
      made?.dispose()
      viewport.current = null
    }
  }, [])

  useEffect(() => {
    viewport.current?.setTheme(!isLightTheme(resolvedTheme))
  }, [resolvedTheme, failed])

  useEffect(() => {
    placeholderOn.current = placeholder
    viewport.current?.setPlaceholder(placeholder)
  }, [placeholder])

  // Escape leaves the expanded view.
  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onExpand(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [expanded, onExpand])

  const v = () => viewport.current
  const setCamera = (next: CameraMode) => {
    setMode(next)
    v()?.setCameraMode(next)
  }

  return (
    <div
      ref={stageRef}
      className={cn(
        // A neutral studio backdrop in every theme; AMOLED keeps true black
        // outside the viewport while the stage itself sits one step lighter.
        "bg-muted/45 dark:bg-composer border-(--edge) relative isolate touch-none overflow-hidden border shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] select-none dark:border-white/[0.1] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_20px_50px_-24px_rgb(0_0_0/0.8)]",
        "ease-standard transition-[border-radius] duration-(--duration-dialog)",
        expanded ? "fixed inset-0 z-[60] rounded-none" : "rounded-2xl",
        className
      )}
    >
      <canvas
        ref={canvasRef}
        className="block size-full outline-none"
        aria-label="3D model viewer. Drag to turn, scroll or pinch to zoom."
      />
      {failed && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <p className="text-muted-foreground max-w-xs text-sm">{failed}</p>
        </div>
      )}
      {overlay}

      {/* Floating toolbar: camera on the left, view and file on the right. */}
      <div
        className={cn(
          "bg-popover/85 border-black/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_18px_44px_-14px_rgba(0,0,0,0.4)] absolute left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full border p-1 backdrop-blur-xl dark:border-white/[0.11] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_20px_48px_-14px_rgba(0,0,0,0.85)]",
          expanded
            ? "bottom-[max(1rem,env(safe-area-inset-bottom))]"
            : "bottom-3"
        )}
      >
        <ToolButton
          label="Orbit"
          pressed={mode === "orbit"}
          onClick={() => setCamera("orbit")}
        >
          <Rotate3d {...ICON} />
        </ToolButton>
        <ToolButton
          label="Pan"
          pressed={mode === "pan"}
          onClick={() => setCamera("pan")}
        >
          <Move {...ICON} />
        </ToolButton>
        <span className="bg-border/70 mx-0.5 h-5 w-px" aria-hidden />
        <ToolButton
          label="Zoom in"
          className={narrow ? "hidden" : undefined}
          disabled={!hasModel}
          onClick={() => v()?.zoom(0.8)}
        >
          <ZoomIn {...ICON} />
        </ToolButton>
        <ToolButton
          label="Zoom out"
          className={narrow ? "hidden" : undefined}
          disabled={!hasModel}
          onClick={() => v()?.zoom(1.25)}
        >
          <ZoomOut {...ICON} />
        </ToolButton>
        <ToolButton
          label="Fit model"
          disabled={!hasModel}
          onClick={() => v()?.fit()}
        >
          <Scan {...ICON} />
        </ToolButton>
        <ToolButton
          label={expanded ? "Exit full screen" : "Full screen"}
          onClick={() => onExpand(!expanded)}
        >
          {expanded ? <Minimize2 {...ICON} /> : <Maximize2 {...ICON} />}
        </ToolButton>
        <span className="bg-border/70 mx-0.5 h-5 w-px" aria-hidden />

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="More view options"
                  className="text-foreground/75 hover:text-foreground hover:bg-accent focus-visible:ring-ring data-[state=open]:bg-selected grid size-9 place-items-center rounded-full transition-colors outline-none focus-visible:ring-[3px]"
                >
                  <Ellipsis {...ICON} />
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="top">More</TooltipContent>
          </Tooltip>
          <DropdownMenuContent side="top" align="end" className="w-52">
            <DropdownMenuItem
              disabled={!hasModel}
              onSelect={() => v()?.resetView()}
            >
              <RotateCcw className="size-4" strokeWidth={1.8} />
              Reset view
            </DropdownMenuItem>
            <DropdownMenuItem
              className={narrow ? undefined : "hidden"}
              disabled={!hasModel}
              onSelect={() => v()?.zoom(0.8)}
            >
              <ZoomIn className="size-4" strokeWidth={1.8} />
              Zoom in
            </DropdownMenuItem>
            <DropdownMenuItem
              className={narrow ? undefined : "hidden"}
              disabled={!hasModel}
              onSelect={() => v()?.zoom(1.25)}
            >
              <ZoomOut className="size-4" strokeWidth={1.8} />
              Zoom out
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={grid}
              onCheckedChange={(on) => {
                setGrid(on)
                v()?.setGrid(on)
              }}
            >
              Floor grid
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={wire}
              disabled={!hasModel}
              onCheckedChange={(on) => {
                setWire(on)
                v()?.setWireframe(on)
              }}
            >
              Wireframe
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild disabled={!canExport || exporting}>
                <Button
                  size="sm"
                  className={cn(
                    "ml-0.5 h-9 gap-1.5 rounded-full",
                    narrow ? "w-9 px-0" : "px-3.5"
                  )}
                  aria-busy={exporting || undefined}
                >
                  {exporting ? (
                    <Loader2
                      className="size-4 animate-spin"
                      strokeWidth={1.8}
                    />
                  ) : (
                    <Download className="size-4" strokeWidth={1.8} />
                  )}
                  <span className={narrow ? "sr-only" : undefined}>
                    {exporting ? "Exporting…" : "Export"}
                  </span>
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="top">Download the model</TooltipContent>
          </Tooltip>
          <DropdownMenuContent side="top" align="end" className="w-60">
            <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
              Download as
            </DropdownMenuLabel>
            {EXPORTS.map((e) => (
              <DropdownMenuItem
                key={e.kind}
                onSelect={() => onExport(e.kind)}
                className="flex-col items-start gap-0"
              >
                <span className="text-sm">{e.label}</span>
                <span className="text-muted-foreground text-xs">{e.hint}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
