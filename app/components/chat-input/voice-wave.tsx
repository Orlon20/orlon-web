"use client"

import { cn } from "@/lib/utils"
import { Loader2, X } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState } from "react"

const BAR = 3
const GAP = 2.5

/**
 * A live wave of the voice while dictating: each bar is the measured
 * loudness of a moment, scrolling in from the right and mirrored around the
 * centre line. Drawn on a canvas so it stays smooth; it only animates while
 * the microphone is open.
 */
export function VoiceWave({
  analyser,
  startedAt,
  transcribing,
  onCancel,
  className,
}: {
  analyser: AnalyserNode | null
  startedAt: number
  transcribing: boolean
  onCancel: () => void
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reduceMotion = useReducedMotion()
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (transcribing) return
    const tick = () => setElapsed(Math.max(0, Date.now() - startedAt))
    tick()
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [startedAt, transcribing])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const reduced = reduceMotion === true
    const mq = matchMedia("(prefers-reduced-motion: reduce)")
    const onMq = () => {
      if (mq.matches) cancelAnimationFrame(frame)
    }
    mq.addEventListener?.("change", onMq)
    const samples = new Uint8Array(analyser?.fftSize ?? 512)
    let levels: number[] = []
    let frame = 0
    let last = 0

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const dpr = Math.min(devicePixelRatio || 1, 2)
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(w * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      const count = Math.max(1, Math.floor(w / (BAR + GAP)))

      // A new bar every ~45ms, from the loudness right now.
      if (now - last > 45) {
        last = now
        let level = 0
        if (analyser && !transcribing) {
          analyser.getByteTimeDomainData(samples)
          let sum = 0
          for (const v of samples) sum += ((v - 128) / 128) ** 2
          // Speech sits low on the meter; lift it so normal talking fills the line.
          level = Math.min(1, Math.sqrt(sum / samples.length) * 4.2)
        }
        levels.push(level)
        if (levels.length > count) levels = levels.slice(-count)
      }

      const color = getComputedStyle(canvas).color
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = color
      const mid = h / 2
      for (let i = 0; i < count; i++) {
        const level = levels[levels.length - count + i] ?? 0
        // Older bars fade toward the left edge.
        ctx.globalAlpha = 0.35 + 0.65 * (i / count)
        const bar = Math.max(2, level * (h - 4))
        const x = w - (count - i) * (BAR + GAP)
        ctx.beginPath()
        ctx.roundRect(x, mid - bar / 2, BAR, bar, BAR / 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      if (reduced && !analyser) cancelAnimationFrame(frame)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      mq.removeEventListener?.("change", onMq)
    }
  }, [analyser, transcribing, reduceMotion])

  const seconds = Math.floor(elapsed / 1000)
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

  return (
    <motion.div
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scaleX: 0.92 }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scaleX: 1 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scaleX: 0.92 }}
      transition={{ duration: reduceMotion ? 0.01 : 0.18 }}
      className={cn(
        "border-border/40 bg-muted/45 flex min-w-0 flex-1 origin-right items-center gap-2 rounded-full border px-2",
        className
      )}
      aria-label={transcribing ? "Transcribing voice typing" : "Listening"}
    >
      {!transcribing && (
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel voice typing"
          className="text-muted-icon hover:text-foreground hover:bg-accent focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-full transition-colors outline-none focus-visible:ring-[3px] md:size-8"
        >
          <X className="size-4" strokeWidth={1.8} />
        </button>
      )}
      <canvas
        ref={canvasRef}
        aria-hidden
        className={cn(
          "text-foreground h-7 min-w-0 flex-1 transition-opacity",
          transcribing && "opacity-40"
        )}
      />
      <span
        aria-hidden
        className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs tabular-nums"
      >
        {transcribing ? (
          <>
            <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
            Transcribing
          </>
        ) : (
          time
        )}
      </span>
    </motion.div>
  )
}
