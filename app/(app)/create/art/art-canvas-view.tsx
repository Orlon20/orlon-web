"use client"

import { OrlonAuthDialog } from "@/app/components/layout/account/orlon-auth-dialog"
import { ErrorNotice } from "@/components/errors/error-notice"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ColorPicker } from "@/components/ui/color-picker"
import { toast } from "@/components/ui/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ImageDeveloping } from "@/app/components/chat/image-developing"
import {
  ART_STYLES,
  ART_TO_3D_STORAGE_KEY,
  buildImprovePrompt,
  GUIDE_OVERLAYS,
  PALETTE_SWATCHES,
  PAPER_TONES,
  type ArtStyleId,
  type GuideOverlayId,
  type PaperTone,
} from "@/lib/create-art/presets"
import { extractChatImage } from "@/lib/create-image/chat"
import { normalizeError, type NormalizedError } from "@/lib/errors"
import { csrfToken, fetchClient } from "@/lib/fetch"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { cn, generateUUID } from "@/lib/utils"
import {
  Box,
  Brush,
  Check,
  ChevronDown,
  ChevronsLeftRight,
  Circle,
  Download,
  Eraser,
  ImagePlus,
  Minus,
  PaintBucket,
  Pipette,
  Redo2,
  SlidersHorizontal,
  Square,
  Trash2,
  Undo2,
  X,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

type DrawTool =
  | "brush"
  | "eraser"
  | "line"
  | "rect"
  | "circle"
  | "fill"
  | "eyedropper"

type GeneratedResult = {
  id: string
  src: string
  beforeSrc: string
  style: ArtStyleId
}

const CANVAS_W = 1024
const CANVAS_H = 1024
const MAX_HISTORY = 12

function exportScaledJpeg(canvas: HTMLCanvasElement, maxSide: number, quality = 0.9): string {
  const scale = Math.min(1, maxSide / Math.max(canvas.width, canvas.height))
  if (scale >= 1) {
    return canvas.toDataURL("image/jpeg", quality)
  }
  const tmp = document.createElement("canvas")
  tmp.width = Math.round(canvas.width * scale)
  tmp.height = Math.round(canvas.height * scale)
  const ctx = tmp.getContext("2d")
  if (!ctx) return canvas.toDataURL("image/jpeg", quality)
  ctx.drawImage(canvas, 0, 0, tmp.width, tmp.height)
  return tmp.toDataURL("image/jpeg", quality)
}

function rgbaToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0"))
      .join("")
  )
}

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace("#", "")
  const n = Number.parseInt(
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean,
    16
  )
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]
}

function floodFillImageData(
  img: ImageData,
  startX: number,
  startY: number,
  fillHex: string,
  tolerance = 32
) {
  const { width, height, data } = img
  const x0 = Math.floor(startX)
  const y0 = Math.floor(startY)
  if (x0 < 0 || y0 < 0 || x0 >= width || y0 >= height) return false

  const startIdx = (y0 * width + x0) * 4
  const sr = data[startIdx]
  const sg = data[startIdx + 1]
  const sb = data[startIdx + 2]
  const sa = data[startIdx + 3]

  const [fr, fg, fb, fa] = hexToRgba(fillHex)
  if (
    Math.abs(sr - fr) <= 4 &&
    Math.abs(sg - fg) <= 4 &&
    Math.abs(sb - fb) <= 4 &&
    Math.abs(sa - fa) <= 4
  ) {
    return false
  }

  const visited = new Uint8Array(width * height)
  const stack: number[] = [x0, y0]

  const matches = (px: number) => {
    const i = px * 4
    return (
      Math.abs(data[i] - sr) <= tolerance &&
      Math.abs(data[i + 1] - sg) <= tolerance &&
      Math.abs(data[i + 2] - sb) <= tolerance &&
      Math.abs(data[i + 3] - sa) <= tolerance
    )
  }

  while (stack.length > 0) {
    const y = stack.pop()!
    const x = stack.pop()!
    const p = y * width + x
    if (visited[p] || !matches(p)) continue

    let lx = x
    while (lx > 0 && !visited[y * width + lx - 1] && matches(y * width + lx - 1)) {
      lx--
    }
    let rx = x
    while (
      rx < width - 1 &&
      !visited[y * width + rx + 1] &&
      matches(y * width + rx + 1)
    ) {
      rx++
    }

    let spanAbove = false
    let spanBelow = false
    for (let cx = lx; cx <= rx; cx++) {
      const idx = y * width + cx
      visited[idx] = 1
      const di = idx * 4
      data[di] = fr
      data[di + 1] = fg
      data[di + 2] = fb
      data[di + 3] = fa

      if (y > 0) {
        const up = (y - 1) * width + cx
        const upMatch = !visited[up] && matches(up)
        if (!spanAbove && upMatch) {
          stack.push(cx, y - 1)
          spanAbove = true
        } else if (spanAbove && !upMatch) {
          spanAbove = false
        }
      }
      if (y < height - 1) {
        const dn = (y + 1) * width + cx
        const dnMatch = !visited[dn] && matches(dn)
        if (!spanBelow && dnMatch) {
          stack.push(cx, y + 1)
          spanBelow = true
        } else if (spanBelow && !dnMatch) {
          spanBelow = false
        }
      }
    }
  }
  return true
}

function GuideOverlaySvg({ guide, dark }: { guide: GuideOverlayId; dark: boolean }) {
  if (guide === "none") return null
  const stroke = dark ? "rgba(255,255,255,0.22)" : "rgba(17,24,39,0.18)"

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full"
    >
      {guide === "thirds" && (
        <g stroke={stroke} strokeWidth="0.35" strokeDasharray="1.5 1.5" fill="none">
          <line x1="33.33" y1="0" x2="33.33" y2="100" />
          <line x1="66.66" y1="0" x2="66.66" y2="100" />
          <line x1="0" y1="33.33" x2="100" y2="33.33" />
          <line x1="0" y1="66.66" x2="100" y2="66.66" />
        </g>
      )}
      {guide === "perspective" && (
        <g stroke={stroke} strokeWidth="0.35" fill="none">
          <line x1="0" y1="48" x2="100" y2="48" strokeDasharray="2 1.5" />
          <circle cx="50" cy="48" r="1" fill={stroke} />
          <line x1="50" y1="48" x2="0" y2="0" />
          <line x1="50" y1="48" x2="100" y2="0" />
          <line x1="50" y1="48" x2="0" y2="100" />
          <line x1="50" y1="48" x2="100" y2="100" />
          <line x1="50" y1="48" x2="50" y2="0" strokeDasharray="1.2 1.5" />
          <line x1="50" y1="48" x2="50" y2="100" strokeDasharray="1.2 1.5" />
        </g>
      )}
      {guide === "mobile" && (
        <g stroke={stroke} strokeWidth="0.45" fill="none">
          <rect x="28" y="6" width="44" height="88" rx="6" />
          <line x1="44" y1="10" x2="56" y2="10" strokeWidth="0.6" />
          <line x1="28" y1="16" x2="72" y2="16" strokeDasharray="1.2 1.2" />
          <line x1="28" y1="84" x2="72" y2="84" strokeDasharray="1.2 1.2" />
        </g>
      )}
      {guide === "browser" && (
        <g stroke={stroke} strokeWidth="0.45" fill="none">
          <rect x="6" y="10" width="88" height="80" rx="3" />
          <line x1="6" y1="18" x2="94" y2="18" />
          <circle cx="11" cy="14" r="1" fill={stroke} />
          <circle cx="15" cy="14" r="1" fill={stroke} />
          <circle cx="19" cy="14" r="1" fill={stroke} />
          <line x1="26" y1="18" x2="26" y2="90" strokeDasharray="1.2 1.2" />
        </g>
      )}
    </svg>
  )
}

export function ArtCanvasView() {
  const router = useRouter()
  const { account } = useOrlonAccount()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const historyRef = useRef<ImageData[]>([])
  const historyIdxRef = useRef(-1)
  const shapeSnapshotRef = useRef<ImageData | null>(null)
  const drawingRef = useRef(false)
  const activePointerRef = useRef<number | null>(null)
  const rafRef = useRef(0)
  const pendingPtsRef = useRef<Array<{ x: number; y: number; w: number }>>([])
  const startPtRef = useRef<{ x: number; y: number } | null>(null)
  const lastPtRef = useRef<{ x: number; y: number } | null>(null)
  const midPtRef = useRef<{ x: number; y: number } | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const resultRef = useRef<HTMLElement>(null)

  const [tool, setTool] = useState<DrawTool>("brush")
  const [color, setColor] = useState("#111827")
  const [brushSize, setBrushSize] = useState(8)
  const [opacity, setOpacity] = useState(1)
  const [paper, setPaper] = useState<PaperTone>(PAPER_TONES[0])
  const [guide, setGuide] = useState<GuideOverlayId>("none")
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [hasDrawn, setHasDrawn] = useState(false)

  const [prompt, setPrompt] = useState("")
  const [styleId, setStyleId] = useState<ArtStyleId>("enhance")
  const [improving, setImproving] = useState(false)
  const [error, setError] = useState<NormalizedError | null>(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [results, setResults] = useState<GeneratedResult[]>([])
  const [activeResult, setActiveResult] = useState<GeneratedResult | null>(null)
  const [resultDismissed, setResultDismissed] = useState(false)
  const [comparePos, setComparePos] = useState(50)
  const [compareMode, setCompareMode] = useState<"split" | "ai" | "sketch">("split")

  // Below the lg breakpoint the result panel sits under the canvas, out of
  // view. Bring it on screen when a result starts or arrives, so pressing
  // Improve on a phone visibly does something.
  const activeResultId = activeResult?.id
  useEffect(() => {
    if (!improving && !activeResultId) return
    if (!window.matchMedia("(max-width: 1023px)").matches) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const id = requestAnimationFrame(() =>
      resultRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" })
    )
    return () => cancelAnimationFrame(id)
  }, [improving, activeResultId])

  const syncHistoryButtons = useCallback(() => {
    setCanUndo(historyIdxRef.current > 0)
    setCanRedo(historyIdxRef.current < historyRef.current.length - 1)
    setHasDrawn(historyIdxRef.current > 0)
  }, [])

  const pushSnapshot = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (!canvas || !ctx) return
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const sliced = historyRef.current.slice(0, historyIdxRef.current + 1)
    sliced.push(snap)
    if (sliced.length > MAX_HISTORY) sliced.shift()
    historyRef.current = sliced
    historyIdxRef.current = sliced.length - 1
    syncHistoryButtons()
  }, [syncHistoryButtons])

  const resetBlank = useCallback((tone: PaperTone) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (!canvas || !ctx) return
    ctx.save()
    ctx.globalAlpha = 1
    ctx.fillStyle = tone.hex
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height)
    historyRef.current = [snap]
    historyIdxRef.current = 0
    setCanUndo(false)
    setCanRedo(false)
    setHasDrawn(false)
  }, [])

  useEffect(() => {
    resetBlank(PAPER_TONES[0])
  }, [resetBlank])

  const undo = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (!canvas || !ctx || historyIdxRef.current <= 0) return
    historyIdxRef.current -= 1
    ctx.putImageData(historyRef.current[historyIdxRef.current], 0, 0)
    syncHistoryButtons()
  }, [syncHistoryButtons])

  const redo = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (
      !canvas ||
      !ctx ||
      historyIdxRef.current >= historyRef.current.length - 1
    )
      return
    historyIdxRef.current += 1
    ctx.putImageData(historyRef.current[historyIdxRef.current], 0, 0)
    syncHistoryButtons()
  }, [syncHistoryButtons])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      switch (e.key.toLowerCase()) {
        case "b":
          setTool("brush")
          break
        case "e":
          setTool("eraser")
          break
        case "g":
          setTool("fill")
          break
        case "l":
          setTool("line")
          break
        case "r":
          setTool("rect")
          break
        case "o":
          setTool("circle")
          break
        case "i":
          setTool("eyedropper")
          break
        case "[":
          setBrushSize((s) => Math.max(2, s - 3))
          break
        case "]":
          setBrushSize((s) => Math.min(48, s + 3))
          break
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [undo, redo])

  const canvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    }
  }

  const drawShape = (
    ctx: CanvasRenderingContext2D,
    from: { x: number; y: number },
    to: { x: number; y: number },
    kind: "line" | "rect" | "circle"
  ) => {
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = brushSize
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.globalAlpha = opacity
    ctx.beginPath()
    if (kind === "line") {
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
    } else if (kind === "rect") {
      ctx.rect(from.x, from.y, to.x - from.x, to.y - from.y)
    } else {
      const rx = Math.abs(to.x - from.x) / 2
      const ry = Math.abs(to.y - from.y) / 2
      const cx = (from.x + to.x) / 2
      const cy = (from.y + to.y) / 2
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2)
    }
    ctx.stroke()
    ctx.restore()
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current || !e.isPrimary) return
    if (e.pointerType === "mouse" && e.button !== 0) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (!canvas || !ctx) return

    const pt = canvasCoords(e)
    if (tool === "eyedropper") {
      const px = ctx.getImageData(
        Math.min(canvas.width - 1, Math.max(0, Math.floor(pt.x))),
        Math.min(canvas.height - 1, Math.max(0, Math.floor(pt.y))),
        1,
        1
      ).data
      setColor(rgbaToHex(px[0], px[1], px[2]))
      setTool("brush")
      return
    }

    if (tool === "fill") {
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
      if (floodFillImageData(data, pt.x, pt.y, color)) {
        ctx.putImageData(data, 0, 0)
        pushSnapshot()
      }
      return
    }

    canvas.setPointerCapture(e.pointerId)
    drawingRef.current = true
    activePointerRef.current = e.pointerId
    startPtRef.current = pt
    lastPtRef.current = pt
    midPtRef.current = pt
    pendingPtsRef.current = []

    if (tool === "line" || tool === "rect" || tool === "circle") {
      shapeSnapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height)
      return
    }

    const pressure =
      e.pointerType === "pen" && e.pressure > 0 ? 0.5 + e.pressure * 0.9 : 1
    ctx.save()
    ctx.fillStyle = tool === "eraser" ? paper.hex : color
    ctx.globalAlpha = tool === "eraser" ? 1 : opacity
    ctx.beginPath()
    ctx.arc(pt.x, pt.y, (brushSize * pressure) / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const flushPending = useCallback(() => {
    rafRef.current = 0
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (!canvas || !ctx || !lastPtRef.current || !midPtRef.current) {
      pendingPtsRef.current = []
      return
    }
    const pts = pendingPtsRef.current
    pendingPtsRef.current = []
    ctx.save()
    ctx.strokeStyle = tool === "eraser" ? paper.hex : color
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.globalAlpha = tool === "eraser" ? 1 : opacity
    ctx.beginPath()
    for (const pt of pts) {
      const mid = {
        x: (lastPtRef.current.x + pt.x) / 2,
        y: (lastPtRef.current.y + pt.y) / 2,
      }
      ctx.lineWidth = pt.w
      ctx.moveTo(midPtRef.current.x, midPtRef.current.y)
      ctx.quadraticCurveTo(lastPtRef.current.x, lastPtRef.current.y, mid.x, mid.y)
      ctx.stroke()
      ctx.beginPath()
      lastPtRef.current = pt
      midPtRef.current = mid
    }
    ctx.restore()
  }, [color, opacity, paper.hex, tool])

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || e.pointerId !== activePointerRef.current) return
    const canvas = canvasRef.current
    if (!canvas || !lastPtRef.current || !midPtRef.current) return

    const rect = canvas.getBoundingClientRect()
    const toPt = (ev: PointerEvent | React.PointerEvent<HTMLCanvasElement>) => ({
      x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
      y: ((ev.clientY - rect.top) / rect.height) * canvas.height,
    })
    const widthFor = (ev: PointerEvent | React.PointerEvent<HTMLCanvasElement>) => {
      const p =
        ev.pointerType === "pen" && "pressure" in ev && ev.pressure > 0
          ? 0.5 + ev.pressure * 0.9
          : 1
      return brushSize * p
    }

    if (tool === "line" || tool === "rect" || tool === "circle") {
      const ctx = canvas.getContext("2d", { willReadFrequently: true })
      if (!ctx) return
      if (shapeSnapshotRef.current) ctx.putImageData(shapeSnapshotRef.current, 0, 0)
      if (startPtRef.current) drawShape(ctx, startPtRef.current, toPt(e), tool)
      return
    }

    const native = e.nativeEvent
    const events =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : [native]
    for (const ev of events.length > 0 ? events : [native]) {
      pendingPtsRef.current.push({ ...toPt(ev), w: widthFor(ev) })
    }
    if (!rafRef.current) rafRef.current = requestAnimationFrame(flushPending)
  }

  const handlePointerUp = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e && activePointerRef.current !== null && e.pointerId !== activePointerRef.current) return
    if (!drawingRef.current) return
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    flushPending()
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    // Flush the tail so fast flicks don't lose their last segment.
    if (canvas && ctx && lastPtRef.current && midPtRef.current && tool !== "line" && tool !== "rect" && tool !== "circle") {
      ctx.save()
      ctx.strokeStyle = tool === "eraser" ? paper.hex : color
      ctx.lineWidth = brushSize
      ctx.lineCap = "round"
      ctx.lineJoin = "round"
      ctx.globalAlpha = tool === "eraser" ? 1 : opacity
      ctx.beginPath()
      ctx.moveTo(midPtRef.current.x, midPtRef.current.y)
      ctx.lineTo(lastPtRef.current.x, lastPtRef.current.y)
      ctx.stroke()
      ctx.restore()
    }
    drawingRef.current = false
    activePointerRef.current = null
    shapeSnapshotRef.current = null
    startPtRef.current = null
    lastPtRef.current = null
    midPtRef.current = null
    pushSnapshot()
  }

  const loadImageSrcToCanvas = useCallback(
    (src: string, blendAlpha = 1) => {
      const img = new window.Image()
      img.crossOrigin = "anonymous"
      img.onload = () => {
        const canvas = canvasRef.current
        const ctx = canvas?.getContext("2d", { willReadFrequently: true })
        if (!canvas || !ctx) return
        ctx.save()
        ctx.globalAlpha = 1
        ctx.fillStyle = paper.hex
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.globalAlpha = blendAlpha
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height)
        const w = img.width * scale
        const h = img.height * scale
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
        ctx.restore()
        pushSnapshot()
      }
      img.onerror = () => {
        toast({ title: "Couldn't place that picture on canvas.", status: "error" })
      }
      img.src = src
    },
    [paper.hex, pushSnapshot]
  )

  const handleUploadFile = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        loadImageSrcToCanvas(reader.result, 1)
      }
    }
    reader.readAsDataURL(file)
  }

  const downloadDataUrl = async (src: string, filename: string) => {
    // Private result URLs need the session cookie; a plain <a download> does
    // not send one, so fetch it as a blob first. Data URLs keep the simple path.
    let href = src
    let revoke: string | null = null
    if (!src.startsWith("data:")) {
      try {
        const res = await fetch(src, { credentials: "same-origin" })
        if (!res.ok) throw new Error(String(res.status))
        revoke = URL.createObjectURL(await res.blob())
        href = revoke
      } catch {
        toast({ title: "Couldn't download that image.", status: "error" })
        return
      }
    }
    const a = document.createElement("a")
    a.href = href
    a.download = filename
    a.click()
    if (revoke) window.setTimeout(() => URL.revokeObjectURL(revoke!), 1000)
  }

  const sendTo3DCreator = (imageSrc: string) => {
    try {
      window.sessionStorage.setItem(
        ART_TO_3D_STORAGE_KEY,
        JSON.stringify({
          image: imageSrc,
          prompt: prompt.trim() || "Turn this design into a 3D model",
        })
      )
      router.push("/create/3d?from=art")
    } catch {
      toast({ title: "Couldn't hand off that image to 3D Creator.", status: "error" })
    }
  }

  const handleImproveWithAI = async () => {
    if (improving) {
      abortRef.current?.abort()
      setImproving(false)
      return
    }
    const canvas = canvasRef.current
    if (!canvas) return
    if (!hasDrawn) {
      toast({ title: "Draw something on the canvas first.", status: "info" })
      return
    }

    const beforeSrc = canvas.toDataURL("image/png")
    if (account.state !== "signedIn") {
      setAuthOpen(true)
      return
    }
    const jpegImage = exportScaledJpeg(canvas, 1024, 0.9)
    const image512 = exportScaledJpeg(canvas, 512, 0.85)
    const jobId = generateUUID()
    const controller = new AbortController()
    abortRef.current = controller
    setImproving(true)
    setResultDismissed(false)
    setError(null)

    try {
      if (!csrfToken()) await fetch("/api/csrf", { cache: "no-store" })
      const finalPrompt = buildImprovePrompt(prompt, styleId)
      const response = await fetchClient("/api/orlon/images", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({
          prompt: finalPrompt,
          job: jobId,
          image: jpegImage,
          image_512: image512,
        }),
      })
      const payload = (await response.json().catch(() => null)) as Record<
        string,
        unknown
      > | null

      if (!response.ok) {
        if (response.status === 401 && !account) {
          setAuthOpen(true)
        }
        const errObj =
          payload && typeof payload.error === "object" && payload.error !== null
            ? (payload.error as Record<string, unknown>)
            : null
        const rawMessage =
          typeof payload?.error === "string"
            ? payload.error
            : typeof errObj?.message === "string"
              ? errObj.message
              : typeof payload?.detail === "string"
                ? payload.detail
                : undefined
        const rawCode =
          typeof payload?.code === "string"
            ? payload.code
            : typeof errObj?.code === "string"
              ? errObj.code
              : undefined

        setError(
          normalizeError({
            surface: "image",
            requestId: jobId,
            status: response.status,
            code: rawCode,
            raw: rawMessage,
          })
        )
        return
      }

      const extracted = extractChatImage(payload, prompt.trim() || "AI Improved Art")
      // Primary images arrive as an id only; fallback images carry a data URL.
      const resultSrc =
        extracted?.src ??
        (extracted?.id ? `/api/orlon/images/${extracted.id}` : null)
      if (!extracted || !resultSrc) {
        setError(
          normalizeError({
            surface: "image",
            requestId: jobId,
            raw: "The image service returned no result.",
          })
        )
        return
      }

      const next: GeneratedResult = {
        id: extracted.id || generateUUID(),
        src: resultSrc,
        beforeSrc,
        style: styleId,
      }
      setResults((prev) => [next, ...prev.slice(0, 7)])
      setActiveResult(next)
      setCompareMode("split")
      setComparePos(50)
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        setError(
          normalizeError({
            surface: "image",
            requestId: jobId,
            raw: err instanceof Error ? err.message : undefined,
          })
        )
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
        setImproving(false)
      }
    }
  }

  const activeStyle = ART_STYLES.find((s) => s.id === styleId) ?? ART_STYLES[0]
  const showSideResult = !resultDismissed && (improving || activeResult !== null || error !== null)

  const TOOLS: { id: DrawTool; label: string; key?: string; Icon: typeof Brush }[] = [
    { id: "brush", label: "Brush", key: "B", Icon: Brush },
    { id: "eraser", label: "Eraser", key: "E", Icon: Eraser },
    { id: "line", label: "Line", key: "L", Icon: Minus },
    { id: "rect", label: "Rectangle", key: "R", Icon: Square },
    { id: "circle", label: "Ellipse", key: "O", Icon: Circle },
    { id: "fill", label: "Fill", key: "G", Icon: PaintBucket },
    { id: "eyedropper", label: "Pick color", key: "I", Icon: Pipette },
  ]

  const tip = (label: string, key?: string) => (
    <TooltipContent side="bottom" sideOffset={8} className="flex items-center gap-2">
      <span>{label}</span>
      {key && (
        <kbd className="border-border/70 text-muted-foreground rounded-[5px] border px-1 font-mono text-[10px] leading-4">
          {key}
        </kbd>
      )}
    </TooltipContent>
  )

  const TOOL_BUTTON =
    "ease-standard focus-visible:ring-ring relative grid size-11 shrink-0 place-items-center rounded-full outline-none transition-colors duration-(--duration-hover) focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-35 pointer-coarse:size-11 [@media(hover:hover)_and_(pointer:fine)]:size-8"
  const HEADER_BUTTON =
    "text-muted-foreground hover:text-foreground hover:bg-accent h-11 gap-1.5 rounded-full px-3 text-[13px] font-normal pointer-coarse:h-11 [@media(hover:hover)_and_(pointer:fine)]:h-8"

  const startCompareDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (compareMode !== "split") return
    const box = event.currentTarget.getBoundingClientRect()
    const move = (x: number) =>
      setComparePos(Math.min(98, Math.max(2, ((x - box.left) / box.width) * 100)))
    move(event.clientX)
    event.currentTarget.setPointerCapture(event.pointerId)
    const target = event.currentTarget
    const onMove = (e: PointerEvent) => move(e.clientX)
    const onUp = () => {
      target.removeEventListener("pointermove", onMove)
      target.removeEventListener("pointerup", onUp)
      target.removeEventListener("pointercancel", onUp)
    }
    target.addEventListener("pointermove", onMove)
    target.addEventListener("pointerup", onUp)
    target.addEventListener("pointercancel", onUp)
  }

  return (
    <TooltipProvider delayDuration={250}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {/* The window's top-right corner belongs to the account controls, so
            the page's own actions sit beside its title. */}
        <header className="flex h-14 shrink-0 items-center gap-2 px-4 max-md:mt-[calc(var(--spacing-app-header)+env(safe-area-inset-top)-0.5rem)] max-md:h-11 pointer-coarse:h-11 md:px-6">
          <h1 className="text-foreground pr-1 text-[15px] font-medium">Sketch</h1>
          <span className="bg-border h-4 w-px max-md:hidden" aria-hidden />
          <div className="flex items-center gap-0.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                handleUploadFile(e.target.files?.[0])
                e.target.value = ""
              }}
            />
            <Button
              type="button"
              variant="ghost"
              onClick={() => fileInputRef.current?.click()}
              className={HEADER_BUTTON}
            >
              <ImagePlus className="size-4" strokeWidth={1.8} />
              <span className="max-sm:sr-only">Import</span>
            </Button>
            {hasDrawn && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  const url = canvasRef.current?.toDataURL("image/png")
                  if (url) sendTo3DCreator(url)
                }}
                className={cn(HEADER_BUTTON, "max-md:hidden")}
              >
                <Box className="size-4" strokeWidth={1.8} />
                <span>Make 3D</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              disabled={!hasDrawn}
              onClick={() => {
                const url = canvasRef.current?.toDataURL("image/png")
                if (url) void downloadDataUrl(url, "orlon-sketch.png")
              }}
              className={HEADER_BUTTON}
            >
              <Download className="size-4" strokeWidth={1.8} />
              <span className="max-sm:sr-only">Save</span>
            </Button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-4 lg:flex-row lg:items-stretch lg:gap-6 lg:overflow-hidden lg:px-6 lg:pb-6">
          <div className="relative flex min-h-0 w-full flex-1 flex-col items-center gap-3 max-lg:max-h-full lg:h-full">
            {/* Tools: one floating bar, grouped by what they change. */}
            <div className="bg-popover border-border/70 flex max-w-full flex-col items-center gap-1 rounded-[28px] border p-1.5 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.35)] md:flex-row md:items-center md:gap-0.5 md:rounded-full md:p-1">
              <div className="flex max-w-full items-center justify-start gap-0.5 overflow-x-auto px-0.5 [scrollbar-width:none] md:justify-center md:overflow-visible [&::-webkit-scrollbar]:hidden">
              {TOOLS.map(({ id, label, key, Icon }) => {
                const active = tool === id
                return (
                  <Tooltip key={id}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => setTool(id)}
                        aria-pressed={active}
                        aria-label={label}
                        className={cn(
                          TOOL_BUTTON,
                          active
                            ? "bg-foreground text-background"
                            : "text-foreground/75 hover:bg-accent hover:text-foreground"
                        )}
                      >
                        <Icon className="size-4" strokeWidth={1.8} />
                      </button>
                    </TooltipTrigger>
                    {tip(label, key)}
                  </Tooltip>
                )
              })}

              </div>
              <span className="bg-border h-px w-full shrink-0 md:h-5 md:w-px md:mx-1" aria-hidden />
              <div className="flex max-w-full items-center gap-0.5 px-0.5">

              <ColorPicker
                compact
                side="bottom"
                label="Brush color"
                suggestionsLabel="Palette"
                value={color}
                suggestions={[...PALETTE_SWATCHES]}
                onChange={(hex) => {
                  setColor(hex)
                  if (tool === "eraser" || tool === "eyedropper") setTool("brush")
                }}
                className="hover:bg-accent size-11 w-11 shrink-0 justify-center rounded-full border-0 p-0 pointer-coarse:size-11 pointer-coarse:w-11 [@media(hover:hover)_and_(pointer:fine)]:size-8 [@media(hover:hover)_and_(pointer:fine)]:w-8 [&>span]:size-[18px] [&>span]:ring-1 [&>span]:ring-black/15 dark:[&>span]:ring-white/25"
              />

              <Popover>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Brush size ${brushSize}px`}
                        className={cn(TOOL_BUTTON, "text-foreground/75 hover:bg-accent hover:text-foreground data-[state=open]:bg-accent")}
                      >
                        <span
                          aria-hidden
                          className="rounded-full bg-current"
                          style={{
                            width: Math.max(3, Math.min(18, brushSize / 2.4)),
                            height: Math.max(3, Math.min(18, brushSize / 2.4)),
                            opacity,
                          }}
                        />
                      </button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  {tip("Size and opacity", "[ ]")}
                </Tooltip>
                <PopoverContent className="w-60 space-y-4 rounded-2xl p-4" side="bottom">
                  <label className="flex min-h-11 flex-col justify-center gap-1 text-[13px]">
                    <span className="flex justify-between">
                      <span className="text-muted-foreground">Size</span>
                      <span className="font-mono text-[12px] tabular-nums">{brushSize}px</span>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={48}
                      value={brushSize}
                      style={{ ["--fill" as never]: `${((brushSize - 2) / 46) * 100}%` }}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="orlon-range w-full"
                    />
                  </label>
                  <label className="flex min-h-11 flex-col justify-center gap-1 text-[13px]">
                    <span className="flex justify-between">
                      <span className="text-muted-foreground">Opacity</span>
                      <span className="font-mono text-[12px] tabular-nums">
                        {Math.round(opacity * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={opacity}
                      style={{ ["--fill" as never]: `${opacity * 100}%` }}
                      onChange={(e) => setOpacity(Number(e.target.value))}
                      className="orlon-range w-full"
                    />
                  </label>
                </PopoverContent>
              </Popover>

              <span className="bg-border mx-1 h-5 w-px shrink-0 max-md:hidden" aria-hidden />

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={undo}
                    disabled={!canUndo}
                    aria-label="Undo"
                    className={cn(TOOL_BUTTON, "text-foreground/75 hover:bg-accent hover:text-foreground")}
                  >
                    <Undo2 className="size-4" strokeWidth={1.8} />
                  </button>
                </TooltipTrigger>
                {tip("Undo", "⌘Z")}
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={redo}
                    disabled={!canRedo}
                    aria-label="Redo"
                    className={cn(TOOL_BUTTON, "text-foreground/75 hover:bg-accent hover:text-foreground")}
                  >
                    <Redo2 className="size-4" strokeWidth={1.8} />
                  </button>
                </TooltipTrigger>
                {tip("Redo", "⇧⌘Z")}
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => resetBlank(paper)}
                    disabled={!hasDrawn}
                    aria-label="Clear canvas"
                    className={cn(TOOL_BUTTON, "text-foreground/75 hover:bg-accent hover:text-foreground")}
                  >
                    <Trash2 className="size-4" strokeWidth={1.8} />
                  </button>
                </TooltipTrigger>
                {tip("Clear canvas")}
              </Tooltip>

              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Guides and paper"
                        className={cn(TOOL_BUTTON, "text-foreground/75 hover:bg-accent hover:text-foreground data-[state=open]:bg-accent")}
                      >
                        <SlidersHorizontal className="size-4" strokeWidth={1.8} />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  {tip("Guides and paper")}
                </Tooltip>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
                    Guide
                  </DropdownMenuLabel>
                  {GUIDE_OVERLAYS.map((g) => (
                    <DropdownMenuItem key={g.id} onSelect={() => setGuide(g.id)}>
                      <span className="flex-1">{g.label}</span>
                      {guide === g.id && <Check className="size-4" strokeWidth={1.8} />}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
                    Paper
                  </DropdownMenuLabel>
                  {PAPER_TONES.map((t) => (
                    <DropdownMenuItem
                      key={t.id}
                      onSelect={() => {
                        setPaper(t)
                        if (!hasDrawn) resetBlank(t)
                      }}
                    >
                      <span
                        className="size-3.5 rounded-full shadow-[inset_0_0_0_1px_rgb(127_127_127/0.35)]"
                        style={{ backgroundColor: t.hex }}
                      />
                      <span className="flex-1">{t.label}</span>
                      {paper.id === t.id && <Check className="size-4" strokeWidth={1.8} />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              </div>
            </div>

            {/* The paper. */}
            <div className="relative flex min-h-0 w-full flex-1 items-center justify-center max-lg:overflow-hidden">
              <div
                className="relative mx-auto aspect-square h-full max-h-full w-auto max-w-[min(100%,600px)] overflow-hidden rounded-[20px] shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_18px_48px_-24px_rgb(0_0_0/0.55)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.06),0_24px_60px_-28px_rgb(0_0_0/0.9)] lg:h-auto lg:w-full"
                style={{ backgroundColor: paper.hex }}
              >
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="block size-full touch-none select-none"
                  style={{ cursor: tool === "fill" ? "cell" : "crosshair" }}
                  aria-label="Drawing canvas"
                />
                <GuideOverlaySvg guide={guide} dark={paper.id === "charcoal"} />
                {!hasDrawn && (
                  <div
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-center",
                      paper.id === "charcoal" ? "text-white/45" : "text-black/35"
                    )}
                  >
                    <Brush className="mb-1 size-5" strokeWidth={1.6} />
                    <p className="text-[15px] font-medium">Draw anything</p>
                    <p className="px-6 text-[13px]">A rough sketch is enough. Orlon finishes it</p>
                  </div>
                )}
              </div>
            </div>

            {/* Prompt: style, an optional note, and the one action. */}
            <div className="bg-composer border-border/70 flex w-full max-w-[600px] shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1.5 rounded-[28px] border p-1.5 transition-[border-color] duration-(--duration-hover) focus-within:border-foreground/20 max-md:p-2 md:flex-nowrap md:rounded-full">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="bg-(--chip) hover:bg-(--chip-hover) text-foreground/90 data-[state=open]:bg-(--chip-hover) inline-flex h-11 shrink-0 items-center gap-1 rounded-full pr-2.5 pl-3.5 text-[13px] transition-colors md:h-9"
                  >
                    <span className="max-w-[8.5rem] truncate md:max-w-[9rem]">{activeStyle.label}</span>
                    <ChevronDown className="text-muted-foreground size-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start" className="max-w-[calc(100vw-2rem)] w-64">
                  {ART_STYLES.map((s) => (
                    <DropdownMenuItem
                      key={s.id}
                      onSelect={() => setStyleId(s.id)}
                      className="items-start gap-2 py-2"
                    >
                      <span className="flex flex-1 flex-col">
                        <span className="text-sm">{s.label}</span>
                        <span className="text-muted-foreground text-xs">{s.hint}</span>
                      </span>
                      {s.id === styleId && <Check className="mt-0.5 size-4" strokeWidth={1.8} />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault()
                    void handleImproveWithAI()
                  }
                }}
                placeholder="What should it become? (optional)"
                aria-label="What the sketch should become"
                className="text-foreground placeholder:text-muted-foreground h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none max-md:order-first max-md:basis-full md:h-9 md:text-sm"
              />

              <Button
                type="button"
                onClick={() => void handleImproveWithAI()}
                disabled={!hasDrawn && !improving}
                className="h-11 shrink-0 gap-1.5 rounded-full px-5 text-[13px] font-medium max-md:ml-auto md:h-9 md:px-4"
              >
                {improving ? (
                  <>
                    <Square className="size-3 fill-current" strokeWidth={0} />
                    <span>Stop</span>
                  </>
                ) : (
                  <span>Improve</span>
                )}
              </Button>
            </div>
          </div>

          {/* Result: appears once there is something to show. */}
          {showSideResult && (
            <aside ref={resultRef} className="bg-card border-border/70 flex w-full max-w-[600px] shrink-0 flex-col gap-3 rounded-[20px] border p-3 max-lg:mt-1 lg:h-full lg:max-h-[720px] lg:w-[400px] lg:self-center">
              <div className="flex h-8 items-center justify-between gap-2 pl-1">
                <span className="text-[13px] font-medium">
                  {improving ? `Improving · ${activeStyle.label}` : "Result"}
                </span>
                <div className="flex items-center gap-1">
                  {activeResult && !improving && (
                    <div className="bg-muted flex rounded-full p-0.5 text-[12px]" role="group" aria-label="View">
                      {(
                        [
                          ["split", "Compare"],
                          ["ai", "Result"],
                          ["sketch", "Sketch"],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={compareMode === id}
                          onClick={() => setCompareMode(id)}
                          className={cn(
                            "rounded-full px-2.5 py-1.5 transition-colors duration-(--duration-hover)",
                            compareMode === id
                              ? "bg-background text-foreground shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setResultDismissed(true)}
                    aria-label="Close result"
                    className="text-muted-foreground hover:text-foreground hover:bg-accent grid size-11 place-items-center rounded-full transition-colors pointer-coarse:size-11 [@media(hover:hover)_and_(pointer:fine)]:size-8"
                  >
                    <X className="size-4" strokeWidth={1.8} />
                  </button>
                </div>
              </div>

              {error && !improving && (
                <ErrorNotice error={error} onRetry={() => void handleImproveWithAI()} />
              )}

              {improving ? (
                <div className="bg-muted/40 border-border/60 relative aspect-square w-full overflow-hidden rounded-[14px] border">
                  <ImageDeveloping />
                </div>
              ) : (
                activeResult && (
                  <div className="flex flex-col gap-3">
                    <div
                      onPointerDown={startCompareDrag}
                      className={cn(
                        "border-border/60 relative aspect-square w-full touch-none overflow-hidden rounded-[14px] border bg-white select-none",
                        compareMode === "split" && "cursor-ew-resize"
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- generated artwork */}
                      <img
                        src={compareMode === "sketch" ? activeResult.beforeSrc : activeResult.src}
                        alt={compareMode === "sketch" ? "Your sketch" : "Improved artwork"}
                        draggable={false}
                        className="orlon-image-reveal block size-full object-contain"
                      />
                      {compareMode === "split" && (
                        <>
                          <div
                            className="absolute inset-0 overflow-hidden"
                            style={{ clipPath: `inset(0 ${100 - comparePos}% 0 0)` }}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element -- original sketch */}
                            <img
                              src={activeResult.beforeSrc}
                              alt="Your sketch"
                              draggable={false}
                              className="block size-full object-contain"
                            />
                          </div>
                          <div
                            aria-hidden
                            className="pointer-events-none absolute inset-y-0 w-px bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.15)]"
                            style={{ left: `${comparePos}%` }}
                          >
                            <span className="absolute top-1/2 left-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-black/70 shadow-[0_2px_10px_rgb(0_0_0/0.25)]">
                              <ChevronsLeftRight className="size-4" strokeWidth={1.8} />
                            </span>
                          </div>
                          <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] text-white">
                            Sketch
                          </span>
                          <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] text-white">
                            Result
                          </span>
                          <input
                            type="range"
                            min={2}
                            max={98}
                            value={Math.round(comparePos)}
                            onChange={(e) => setComparePos(Number(e.target.value))}
                            aria-label="Compare sketch and result"
                            className="sr-only"
                          />
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        onClick={() => loadImageSrcToCanvas(activeResult.src, 1)}
                        className="h-9 gap-1.5 rounded-full px-4 text-[13px]"
                      >
                        <Brush className="size-4" strokeWidth={1.8} />
                        <span>Paint over</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => loadImageSrcToCanvas(activeResult.src, 0.35)}
                        className={HEADER_BUTTON}
                      >
                        Trace
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => sendTo3DCreator(activeResult.src)}
                        className={HEADER_BUTTON}
                      >
                        <Box className="size-4" strokeWidth={1.8} />
                        <span>Make 3D</span>
                      </Button>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => void downloadDataUrl(activeResult.src, "orlon-improved-art.png")}
                            aria-label="Save image"
                            className={cn(HEADER_BUTTON, "ml-auto w-11 px-0 md:w-9")}
                          >
                            <Download className="size-4" strokeWidth={1.8} />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Save image</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                )
              )}

              {results.length > 1 && !improving && (
                <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5 [scrollbar-width:none]">
                  {results.map((item, index) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveResult(item)}
                      aria-label={`Version ${results.length - index}`}
                      aria-pressed={activeResult?.id === item.id}
                      className={cn(
                        "size-12 shrink-0 overflow-hidden rounded-[10px] border-2 transition-[border-color,opacity] duration-(--duration-hover)",
                        activeResult?.id === item.id
                          ? "border-foreground"
                          : "border-transparent opacity-60 hover:opacity-100"
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- version strip */}
                      <img src={item.src} alt="" className="size-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </aside>
          )}
        </div>

        <OrlonAuthDialog open={authOpen} onOpenChange={setAuthOpen} initialMode="signup" />
      </div>
    </TooltipProvider>
  )
}
