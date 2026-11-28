import { Markdown } from "@/components/prompt-kit/markdown"
import { cn } from "@/lib/utils"
import { CaretDownIcon } from "@phosphor-icons/react"
import { AnimatePresence, motion } from "motion/react"
import { useState } from "react"

type ReasoningProps = {
  reasoning: string
  isStreaming?: boolean
}

const TRANSITION = {
  type: "spring",
  duration: 0.2,
  bounce: 0,
}

export function Reasoning({ reasoning, isStreaming }: ReasoningProps) {
  // Stays closed while thinking and after; it opens only when tapped.
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <div>
      <button
        className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-[13px] transition-colors"
        onClick={() => setIsExpanded((expanded) => !expanded)}
        type="button"
        aria-expanded={isExpanded}
      >
        {isStreaming ? (
          <span className="shimmer-text">Thinking</span>
        ) : (
          <span>Thought it through</span>
        )}
        {!isStreaming && (
          <CaretDownIcon
            className={cn(
              "size-3 transition-transform",
              isExpanded ? "rotate-180" : ""
            )}
          />
        )}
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
            <div className="text-muted-foreground border-muted-foreground/20 flex flex-col border-l pl-4 text-sm">
              <Markdown>{reasoning}</Markdown>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
