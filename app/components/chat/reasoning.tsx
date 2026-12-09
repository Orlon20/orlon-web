import { Markdown } from "@/components/prompt-kit/markdown"
import { cn } from "@/lib/utils"
import { CaretDownIcon } from "@phosphor-icons/react"
import { AnimatePresence, motion } from "motion/react"
import { useEffect, useRef, useState } from "react"

type ReasoningProps = {
  reasoning: string
  isStreaming?: boolean
}

const TRANSITION = {
  type: "spring",
  duration: 0.2,
  bounce: 0,
}

/** A short, calm duration: "8s", "1m 12s". */
function formatDuration(seconds: number) {
  const whole = Math.max(1, Math.round(seconds))
  if (whole < 60) return `${whole}s`
  const minutes = Math.floor(whole / 60)
  const rest = whole % 60
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`
}

export function Reasoning({ reasoning, isStreaming }: ReasoningProps) {
  // Stays closed while thinking and after; it opens only when tapped. The
  // label still says how long the model spent before its first word.
  const [isExpanded, setIsExpanded] = useState(false)
  const startedAt = useRef<number | null>(null)
  const [seconds, setSeconds] = useState<number | null>(null)

  useEffect(() => {
    if (isStreaming) {
      startedAt.current = Date.now()
      setSeconds(null)
      return
    }
    if (startedAt.current !== null) {
      setSeconds((Date.now() - startedAt.current) / 1000)
      startedAt.current = null
    }
  }, [isStreaming])

  return (
    <div>
      <button
        className="text-muted-foreground hover:text-foreground hover:bg-accent/65 hover:border-(--edge) focus-visible:ring-ring -ml-1.5 inline-flex min-h-7 items-center gap-1.5 rounded-full border border-transparent px-2.5 py-0.5 text-sm font-medium transition-[color,background-color,border-color,transform] duration-150 outline-none focus-visible:ring-[3px] active:scale-[0.98] pointer-coarse:min-h-11"
        onClick={() => setIsExpanded((expanded) => !expanded)}
        type="button"
        aria-expanded={isExpanded}
      >
        {isStreaming ? (
          <span className="shimmer-text">Thinking</span>
        ) : seconds !== null ? (
          <span>Thought for {formatDuration(seconds)}</span>
        ) : (
          <span>Thought it through</span>
        )}
        <CaretDownIcon
          className={cn(
            "size-3.5 transition-transform",
            isExpanded ? "rotate-180" : ""
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            className="mt-2 overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={TRANSITION}
          >
            <div className="text-muted-foreground border-muted-foreground/20 flex flex-col border-l pl-4 text-[0.9375rem] leading-6">
              <Markdown>{reasoning}</Markdown>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
