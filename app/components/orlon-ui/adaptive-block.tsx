"use client"

import { EASE_STANDARD } from "@/lib/motion"
import { submitToChat } from "@/lib/orlon-ui/actions"
import { parseAdaptive } from "@/lib/orlon-ui/adaptive"
import { useCanvas } from "@/lib/orlon-ui/canvas"
import { useSmartUiScope } from "@/lib/orlon-ui/scope"
import { AdaptiveFrame } from "@/lib/orlon-ui/sandbox/adaptive-frame"
import { PanelRight } from "lucide-react"
import { motion } from "motion/react"
import { useMemo } from "react"

/**
 * Renders one Adaptive UI block from a reply.
 *
 * The block is parsed and validated first; only a complete, valid interface is
 * mounted in the sandbox. While it is still arriving the frame is not created,
 * so a half-written script never runs. If a finished block is malformed it is
 * replaced by a short note: the surrounding answer is still readable, and the
 * conversation is never interrupted by a bad visualization.
 *
 * A follow-up offered from inside the frame goes through the same submission
 * path as a follow-up chip, so limits, account checks and the model choice all
 * still apply. It is only live on the newest answer, so an old answer cannot
 * quietly send a message.
 */
export function AdaptiveBlock({
  source,
  complete,
}: {
  source: string
  /** False while the reply is still streaming. */
  complete: boolean
}) {
  const scope = useSmartUiScope()
  const { openCanvas } = useCanvas()
  const spec = useMemo(() => parseAdaptive(source), [source])

  if (!spec) {
    if (!complete) return <AdaptiveFrame html="" streaming />
    return (
      <div className="text-muted-foreground my-3 flex flex-wrap items-center gap-2 text-[13px] leading-6">
        <span>This interactive answer couldn’t be displayed.</span>
        {scope.live && (
          <button
            type="button"
            onClick={() =>
              void submitToChat("Try again with a simpler interactive answer.")
            }
            className="text-foreground/85 hover:text-foreground underline underline-offset-4 transition-colors"
          >
            Try simpler version
          </button>
        )}
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_STANDARD }}
      className="group/adaptive not-prose relative my-3 w-full min-w-0"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        {spec.hint ? (
          <p className="text-muted-foreground text-[12px] leading-5">
            {spec.hint}
          </p>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() =>
            openCanvas({
              kind: "adaptive",
              title: spec.title,
              html: spec.html,
              css: spec.css,
              js: spec.js,
            })
          }
          aria-label="Open in Canvas"
          className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring inline-flex min-h-6 items-center gap-1 rounded-md px-2 text-[11px] opacity-0 transition-opacity duration-150 outline-none group-hover/adaptive:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] pointer-coarse:min-h-11 [@media(hover:none)]:opacity-100"
        >
          <PanelRight className="size-3" strokeWidth={1.8} />
          Canvas
        </button>
      </div>
      <AdaptiveFrame
        html={spec.html}
        css={spec.css}
        js={spec.js}
        label={spec.title}
        framed={false}
        onPrompt={scope.live ? (text) => void submitToChat(text) : undefined}
      />
    </motion.div>
  )
}
