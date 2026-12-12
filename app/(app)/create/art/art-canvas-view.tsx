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
import { loadDraft, saveDraft } from "@/lib/create-art/draft"
import { pictureJpeg, sketchJpeg, sketchPng } from "@/lib/create-art/export"
import { constrainShape, floodFill } from "@/lib/create-art/fill"
import { savePicture } from "@/app/components/images/image-actions"
import { imageApi } from "@/lib/create-image/api"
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

function rgbaToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0"))
      .join("")
  )
}

type Snapshot = { image: ImageData; blank: boolean }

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
  // The stroke being drawn sits on its own layer until it is finished, so a
  // see-through brush stays even instead of darkening wherever it overlaps.
  const strokeRef = useRef<HTMLCanvasElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const historyRef = useRef<Snapshot[]>([])
  const historyIdxRef = useRef(-1)
  const drawingRef = useRef(false)
  const activePointerRef = useRef<number | null>(null)
  const rafRef = useRef(0)
  const pendingPtsRef = useRef<Array<{ x: number; y: number; w: number }>>([])
  const startPtRef = useRef<{ x: number; y: number } | null>(null)
  const lastPtRef = useRef<{ x: number; y: number } | null>(null)
  const midPtRef = useRef<{ x: number; y: number } | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const jobRef = useRef<string | null>(null)
  // Every version of a sketch belongs to one conversation, not a new one each.
  const conversationRef = useRef<string | null>(null)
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
  const [dropping, setDropping] = useState(false)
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

  const owner = account.state === "signedIn" ? account.user.username : null
  const ownerRef = useRef(owner)
  const paperRef = useRef(paper)
  useEffect(() => {
    ownerRef.current = owner
    paperRef.current = paper
  })
  const draftTimer = useRef<number | undefined>(undefined)

  const keepDraft = useCallback(() => {
    window.clearTimeout(draftTimer.current)
    draftTimer.current = window.setTimeout(() => {
      const canvas = canvasRef.current
      if (!canvas) return
      if (historyRef.current[historyIdxRef.current]?.blank) {
        void saveDraft(ownerRef.current, null)
        return
      }
      canvas.toBlob((png) => {
        if (png) void saveDraft(ownerRef.current, { png, paper: paperRef.current.id })
      })
    }, 500)
  }, [])

  const syncHistoryButtons = useCallback(() => {
    setCanUndo(historyIdxRef.current > 0)
    setCanRedo(historyIdxRef.current < historyRef.current.length - 1)
    setHasDrawn(historyRef.current[historyIdxRef.current]?.blank === false)
    keepDraft()
  }, [keepDraft])

  const pushSnapshot = useCallback((blank = false) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (!canvas || !ctx) return
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const sliced = historyRef.current.slice(0, historyIdxRef.current + 1)
    sliced.push({ image, blank })
    if (sliced.length > MAX_HISTORY) sliced.shift()
    historyRef.current = sliced
    historyIdxRef.current = sliced.length - 1
    syncHistoryButtons()
  }, [syncHistoryButtons])

  // Clearing is one more step in the history, so it can be undone.
  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current
    canvas?.getContext("2d", { willReadFrequently: true })?.clearRect(0, 0, canvas.width, canvas.height)
    pushSnapshot(true)
  }, [pushSnapshot])

  // Start blank, then bring back an unfinished sketch from this device.
  useEffect(() => {
    if (historyRef.current.length) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (!canvas || !ctx) return
    historyRef.current = [
      { image: ctx.getImageData(0, 0, canvas.width, canvas.height), blank: true },
    ]
    historyIdxRef.current = 0
    void loadDraft(ownerRef.current).then(async (draft) => {
      // Someone who already started drawing keeps what they drew.
      if (!draft || historyRef.current.length > 1 || drawingRef.current) return
      const bitmap = await createImageBitmap(draft.png).catch(() => null)
      if (!bitmap || historyRef.current.length > 1 || drawingRef.current) return
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      setPaper(PAPER_TONES.find((tone) => tone.id === draft.paper) ?? PAPER_TONES[0])
      pushSnapshot()
    })
  }, [pushSnapshot])

  const undo = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (!canvas || !ctx || historyIdxRef.current <= 0) return
    historyIdxRef.current -= 1
    ctx.putImageData(historyRef.current[historyIdxRef.current].image, 0, 0)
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
    ctx.putImageData(historyRef.current[historyIdxRef.current].image, 0, 0)
    syncHistoryButtons()
  }, [syncHistoryButtons])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        document.querySelector('[role="dialog"], [role="menu"]')
      )
        return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault()
        redo()
        return
      }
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

  const strokeTarget = useCallback(() => {
    const ctx =
      tool === "eraser"
        ? canvasRef.current?.getContext("2d", { willReadFrequently: true })
        : strokeRef.current?.getContext("2d")
    if (!ctx) return null
    ctx.globalCompositeOperation =
      tool === "eraser" ? "destination-out" : "source-over"
    ctx.fillStyle = ctx.strokeStyle = tool === "eraser" ? "#000000" : color
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    return ctx
  }, [color, tool])

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current || !e.isPrimary) return
    if (e.pointerType === "mouse" && e.button !== 0) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    if (!canvas || !ctx) return

    const pt = canvasCoords(e)
    if (tool === "eyedropper") {
      const [r, g, b, a] = ctx.getImageData(
        Math.min(canvas.width - 1, Math.max(0, Math.floor(pt.x))),
        Math.min(canvas.height - 1, Math.max(0, Math.floor(pt.y))),
        1,
        1
      ).data
      // Bare paper has no ink to read, so it gives the paper's own colour.
      setColor(a < 128 ? paper.hex : rgbaToHex(r, g, b))
      setTool("brush")
      return
    }

    if (tool === "fill") {
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
      if (floodFill(data, pt.x, pt.y, color, opacity)) {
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
    if (tool === "line" || tool === "rect" || tool === "circle") return

    const pressure =
      e.pointerType === "pen" && e.pressure > 0 ? 0.5 + e.pressure * 0.9 : 1
    const target = strokeTarget()
    if (!target) return
    target.beginPath()
    target.arc(pt.x, pt.y, (brushSize * pressure) / 2, 0, Math.PI * 2)
    target.fill()
    target.globalCompositeOperation = "source-over"
  }

  const flushPending = useCallback(() => {
    rafRef.current = 0
    const pts = pendingPtsRef.current
    pendingPtsRef.current = []
    const ctx = strokeTarget()
    if (!ctx || !lastPtRef.current || !midPtRef.current) return
    for (const pt of pts) {
      const mid = {
        x: (lastPtRef.current.x + pt.x) / 2,
        y: (lastPtRef.current.y + pt.y) / 2,
      }
      ctx.lineWidth = pt.w
      ctx.beginPath()
      ctx.moveTo(midPtRef.current.x, midPtRef.current.y)
      ctx.quadraticCurveTo(lastPtRef.current.x, lastPtRef.current.y, mid.x, mid.y)
      ctx.stroke()
      lastPtRef.current = pt
      midPtRef.current = mid
    }
    ctx.globalCompositeOperation = "source-over"
  }, [strokeTarget])

  // A ring the size of the brush follows the mouse, so it is clear what the
  // next stroke will cover.
  const ringed = tool === "brush" || tool === "eraser"
  const moveCursor = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ring = cursorRef.current
    if (!ring) return
    const rect = e.currentTarget.getBoundingClientRect()
    const size = Math.max(4, (brushSize / CANVAS_W) * rect.width)
    ring.style.opacity = e.pointerType === "mouse" && ringed ? "1" : "0"
    ring.style.width = ring.style.height = `${size}px`
    ring.style.transform = `translate(${e.clientX - rect.left - size / 2}px, ${e.clientY - rect.top - size / 2}px)`
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    moveCursor(e)
    if (!drawingRef.current || e.pointerId !== activePointerRef.current) return
    const canvas = canvasRef.current
    if (!canvas || !lastPtRef.current || !midPtRef.current) return

    const rect = canvas.getBoundingClientRect()
    const toPt = (ev: PointerEvent | React.PointerEvent<HTMLCanvasElement>) => ({
      x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
      y: ((ev.clientY - rect.top) / rect.height) * canvas.height,
    })
    const widthFor = (ev: PointerEvent) =>
      brushSize *
      (ev.pointerType === "pen" && ev.pressure > 0 ? 0.5 + ev.pressure * 0.9 : 1)

    if (tool === "line" || tool === "rect" || tool === "circle") {
      const from = startPtRef.current
      if (!from) return
      const to = toPt(e)
      drawShape(from, e.shiftKey ? constrainShape(from, to, tool) : to, tool)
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
    const shape = tool === "line" || tool === "rect" || tool === "circle"
    if (!shape) {
      const tail = pendingPtsRef.current.at(-1)?.w
      flushPending()
      // The curve stops half way to the last point; finish the last stretch so
      // fast flicks don't lose their end.
      const ctx = strokeTarget()
      if (ctx && lastPtRef.current && midPtRef.current) {
        if (tail) ctx.lineWidth = tail
        ctx.beginPath()
        ctx.moveTo(midPtRef.current.x, midPtRef.current.y)
        ctx.lineTo(lastPtRef.current.x, lastPtRef.current.y)
        if (lastPtRef.current !== startPtRef.current) ctx.stroke()
        ctx.globalCompositeOperation = "source-over"
      }
    }
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d", { willReadFrequently: true })
    const stroke = strokeLayer()
    if (ctx && stroke && tool !== "eraser") {
      ctx.globalAlpha = opacity
      ctx.drawImage(stroke.layer, 0, 0)
      ctx.globalAlpha = 1
      stroke.ctx.clearRect(0, 0, stroke.layer.width, stroke.layer.height)
    }
    drawingRef.current = false
    activePointerRef.current = null
    startPtRef.current = null
    lastPtRef.current = null
    midPtRef.current = null
    pushSnapshot()
  }

  // Keyboard drawing: a cursor that lives on the canvas, moved with the
  // arrow keys. Space presses the brush down; moving while pressed draws
  // through the same stroke pipeline as the pointer. Enter releases.
  const kbCursorRef = useRef<{ x: number; y: number } | null>(null)
  const kbDownRef = useRef(false)

  const kbStrokeTo = useCallback(
    (to: { x: number; y: number }) => {
      const from = kbCursorRef.current
      if (!from) return
      if (tool === "line" || tool === "rect" || tool === "circle") {
        drawShape(from, to, tool)
        return
      }
      const ctx = strokeTarget()
      if (!ctx) return
      ctx.lineWidth = brushSize
      ctx.lineCap = "round"
      ctx.lineJoin = "round"
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()
      ctx.globalCompositeOperation = "source-over"
    },
    [tool, brushSize, strokeTarget]
  )

  const handleCanvasKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current
      if (!canvas) return
      if (!kbCursorRef.current) {
        kbCursorRef.current = { x: canvas.width / 2, y: canvas.height / 2 }
      }
      const cur = kbCursorRef.current
      const step = e.shiftKey ? 40 : 12
      let next: { x: number; y: number } | null = null
      switch (e.key) {
        case "ArrowLeft":
          next = { x: cur.x - step, y: cur.y }
          break
        case "ArrowRight":
          next = { x: cur.x + step, y: cur.y }
          break
        case "ArrowUp":
          next = { x: cur.x, y: cur.y - step }
          break
        case "ArrowDown":
          next = { x: cur.x, y: cur.y + step }
          break
        case " ":
          if (!kbDownRef.current) {
            kbDownRef.current = true
            if (tool === "fill") {
              const ctx = canvas.getContext("2d", { willReadFrequently: true })
              if (ctx) {
                const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
                if (floodFill(data, cur.x, cur.y, color, opacity)) {
                  ctx.putImageData(data, 0, 0)
                  pushSnapshot()
                }
              }
            } else if (tool === "eyedropper") {
              const ctx = canvas.getContext("2d", { willReadFrequently: true })
              if (ctx) {
                const [r, g, b, a] = ctx.getImageData(
                  Math.min(canvas.width - 1, Math.max(0, Math.floor(cur.x))),
                  Math.min(canvas.height - 1, Math.max(0, Math.floor(cur.y))),
                  1,
                  1
                ).data
                setColor(a < 128 ? paper.hex : rgbaToHex(r, g, b))
                setTool("brush")
              }
            }
          }
          break
        case "Enter":
          if (kbDownRef.current) {
            kbDownRef.current = false
            handlePointerUp()
          }
          break
        default:
          return
      }
      if (next) {
        const clamped = {
          x: Math.min(canvas.width, Math.max(0, next.x)),
          y: Math.min(canvas.height, Math.max(0, next.y)),
        }
        if (kbDownRef.current) kbStrokeTo(clamped)
        kbCursorRef.current = clamped
        const ring = cursorRef.current
        if (ring) {
          const rect = canvas.getBoundingClientRect()
          const size = Math.max(4, (brushSize / CANVAS_W) * rect.width)
          ring.style.opacity = "1"
          ring.style.width = ring.style.height = `${size}px`
          ring.style.transform = `translate(${(clamped.x / canvas.width) * rect.width - size / 2}px, ${(clamped.y / canvas.height) * rect.height - size / 2}px)`
        }
      }
      e.preventDefault()
    },
    [tool, color, opacity, brushSize, kbStrokeTo, handlePointerUp, pushSnapshot, paper]
  )

  function strokeLayer() {
    const layer = strokeRef.current
    const ctx = layer?.getContext("2d")
    return layer && ctx ? { layer, ctx } : null
  }

  function drawShape(
    from: { x: number; y: number },
    to: { x: number; y: number },
    kind: "line" | "rect" | "circle"
  ) {
    const stroke = strokeLayer()
    if (!stroke) return
    const { layer, ctx } = stroke
    ctx.clearRect(0, 0, layer.width, layer.height)
    ctx.strokeStyle = color
    ctx.lineWidth = brushSize
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.beginPath()
    if (kind === "line") {
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
    } else if (kind === "rect") {
      ctx.rect(from.x, from.y, to.x - from.x, to.y - from.y)
    } else {
      ctx.ellipse(
        (from.x + to.x) / 2,
        (from.y + to.y) / 2,
        Math.max(1, Math.abs(to.x - from.x) / 2),
        Math.max(1, Math.abs(to.y - from.y) / 2),
        0,
        0,
        Math.PI * 2
      )
    }
    ctx.stroke()
  }

  /** Where the current stroke is painted: the eraser cuts the drawing itself. */

  const loadImageSrcToCanvas = useCallback(
    (src: string, blendAlpha = 1) => {
      const img = new window.Image()
      img.crossOrigin = "anonymous"
      img.onload = () => {
        const canvas = canvasRef.current
        const ctx = canvas?.getContext("2d", { willReadFrequently: true })
        if (!canvas || !ctx) return
        ctx.save()
        ctx.clearRect(0, 0, canvas.width, canvas.height)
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
    [pushSnapshot]
  )

  const handleUploadFile = useCallback((file: File | undefined) => {
    if (!file) return
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      toast({ title: "Use a PNG, JPEG or WebP picture.", status: "info" })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        loadImageSrcToCanvas(reader.result, 1)
      }
    }
    reader.readAsDataURL(file)
  }, [loadImageSrcToCanvas])

  // Paste a screenshot or photo straight onto the paper.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) =>
        f.type.startsWith("image/")
      )
      if (!file) return
      e.preventDefault()
      handleUploadFile(file)
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [handleUploadFile])

  const sendTo3DCreator = async (picture: () => string | Promise<string>) => {
    try {
      // 3D Creator reads embedded JPEGs only, whatever the picture is here.
      const imageSrc = await picture()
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
      // Stop the work on the server too, not only the wait for it.
      if (jobRef.current) void imageApi.stop(jobRef.current)
      abortRef.current?.abort()
      conversationRef.current = null
      setImproving(false)
      return
    }
    const canvas = canvasRef.current
    if (!canvas) return
    if (!hasDrawn) {
      toast({ title: "Draw something on the canvas first.", status: "info" })
      return
    }

    if (account.state !== "signedIn") {
      setAuthOpen(true)
      return
    }
    let beforeSrc: string, jpegImage: string, image512: string
    try {
      beforeSrc = sketchPng(canvas, paper.hex)
      jpegImage = sketchJpeg(canvas, paper.hex)
      image512 = sketchJpeg(canvas, paper.hex, 512)
    } catch {
      toast({ title: "That sketch couldn't be read. Try again.", status: "error" })
      return
    }
    const jobId = generateUUID()
    const controller = new AbortController()
    abortRef.current = controller
    jobRef.current = jobId
    setImproving(true)
    setResultDismissed(false)
    setError(null)

    try {
      if (!csrfToken()) await fetch("/api/csrf", { cache: "no-store" })
      const finalPrompt = buildImprovePrompt(prompt, styleId)
      const send = () =>
        fetchClient("/api/orlon/images", {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({
            prompt: finalPrompt,
            job: jobId,
            image: jpegImage,
            image_512: image512,
            ...(conversationRef.current
              ? { conversation_id: conversationRef.current }
              : {}),
          }),
        })
      let response = await send()
      // Its conversation may have been deleted in the meantime: start another.
      if (response.status === 404 && conversationRef.current) {
        conversationRef.current = null
        response = await send()
      }
      const payload = (await response.json().catch(() => null)) as Record<
        string,
        unknown
      > | null

      if (!response.ok) {
        if (response.status === 401) {
          setAuthOpen(true)
          return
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

      if (payload?.stopped) return
      if (typeof payload?.conversation_id === "string")
        conversationRef.current = payload.conversation_id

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
                  const canvas = canvasRef.current
                  if (canvas)
                    void sendTo3DCreator(() => sketchJpeg(canvas, paper.hex))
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
                const canvas = canvasRef.current
                if (canvas)
                  void savePicture({
                    src: sketchPng(canvas, paper.hex),
                    name: "orlon-sketch",
                  })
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
                        aria-keyshortcuts={key}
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
                    onClick={clearCanvas}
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
                        keepDraft()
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
            <div className="relative [container-type:size] flex min-h-0 w-full flex-1 items-center justify-center max-lg:min-h-64">
              <div
                className="relative size-[min(100cqw,100cqh,640px)] shrink-0 overflow-hidden rounded-[20px] shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_18px_48px_-24px_rgb(0_0_0/0.55)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.06),0_24px_60px_-28px_rgb(0_0_0/0.9)]"
                style={{ backgroundColor: paper.hex }}
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes("Files")) return
                  e.preventDefault()
                  setDropping(true)
                }}
                onDragLeave={() => setDropping(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDropping(false)
                  handleUploadFile(e.dataTransfer.files[0])
                }}
              >
                <canvas
                  ref={canvasRef}
                  role="application"
                  tabIndex={0}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onPointerLeave={() => {
                    if (cursorRef.current) cursorRef.current.style.opacity = "0"
                  }}
                  onKeyDown={handleCanvasKeyDown}
                  className="block size-full touch-none select-none focus-visible:ring-ring focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:outline-none"
                  style={{
                    cursor: tool === "fill" ? "cell" : ringed ? "none" : "crosshair",
                  }}
                  aria-label="Drawing canvas. Arrow keys move the brush, Shift moves faster, Space presses down to draw, Enter lifts."
                />
                <canvas
                  ref={strokeRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  aria-hidden
                  className="pointer-events-none absolute inset-0 size-full"
                  style={{ opacity }}
                />
                <div
                  ref={cursorRef}
                  aria-hidden
                  className="pointer-events-none absolute top-0 left-0 rounded-full opacity-0 shadow-[0_0_0_1px_rgb(255_255_255/0.9),0_0_0_2px_rgb(0_0_0/0.55)]"
                />
                {dropping && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-[inherit] bg-black/45 text-[15px] font-medium text-white backdrop-blur-sm"
                  >
                    Drop to place it here
                  </div>
                )}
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
                        loading="lazy"
                        decoding="async"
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
                              loading="lazy"
                              decoding="async"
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
                        onClick={() => void sendTo3DCreator(() => pictureJpeg(activeResult.src))}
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
                            onClick={() => void savePicture({ src: activeResult.src, name: "orlon-improved-art" })}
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
                      <img src={item.src} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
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
