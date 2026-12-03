"use client"

import { COMPOSER_SEND_BUTTON } from "@/app/components/chat-input/composer-styles"
import { PromptInputAction } from "@/components/prompt-kit/prompt-input"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ArrowUp, Square } from "lucide-react"
import { useCallback, useRef } from "react"

/**
 * One send/stop control for Chat, Image and 3D. The quiet resting surface,
 * primary ready state and inline stop swap are shared so the three composers
 * cannot drift apart.
 */
export function ComposerSendButton({
  canSend,
  generating,
  sendLabel,
  stopLabel,
  onSend,
  onStop,
  className,
}: {
  canSend: boolean
  generating: boolean
  sendLabel: string
  stopLabel: string
  onSend: () => void
  onStop: () => void
  className?: string
}) {
  const ready = canSend && !generating
  const touchPending = useRef(false)
  // A touch tap acts on pointerup. The browser may or may not still dispatch
  // the compatibility click afterwards, so clicks are ignored for a moment
  // instead of using a flag that could swallow the next mouse click.
  const ignoreClickUntil = useRef(0)

  const act = useCallback(() => {
    if (generating) onStop()
    else if (canSend) onSend()
  }, [canSend, generating, onSend, onStop])

  return (
    <PromptInputAction tooltip={generating ? stopLabel : sendLabel}>
      <Button
        size="sm"
        type="button"
        className={cn(COMPOSER_SEND_BUTTON, "touch-manipulation", className)}
        disabled={!generating && !canSend}
        // The text field keeps focus while the press starts, so a touch
        // keyboard does not close before submission and a mouse press does
        // not strand focus on a button that disables itself. Acting on
        // pointerup also makes the first tap reliable on engines that
        // suppress the compatibility click after a cancelled pointerdown.
        onPointerDown={(event) => {
          event.preventDefault()
          if (event.pointerType === "touch") touchPending.current = true
        }}
        onPointerUp={(event) => {
          if (event.pointerType !== "touch" || !touchPending.current) return
          touchPending.current = false
          ignoreClickUntil.current = Date.now() + 700
          // Releasing away from the button cancels the action, matching a
          // normal button, even though touch pointerup is retargeted here.
          const rect = event.currentTarget.getBoundingClientRect()
          const inside =
            event.clientX >= rect.left &&
            event.clientX <= rect.right &&
            event.clientY >= rect.top &&
            event.clientY <= rect.bottom
          if (inside) act()
        }}
        onPointerCancel={() => {
          touchPending.current = false
        }}
        onClick={() => {
          if (Date.now() < ignoreClickUntil.current) return
          act()
        }}
        data-icon-motion={generating ? "stop" : "send"}
        data-ready={ready ? "true" : "false"}
        data-generating={generating ? "true" : "false"}
        aria-label={generating ? stopLabel : sendLabel}
      >
        <span className="grid size-[18px] place-items-center" aria-hidden>
          <ArrowUp
            className={cn(
              "ease-standard col-start-1 row-start-1 size-[18px] transition-[opacity,transform] duration-(--duration-select) motion-reduce:transition-none",
              generating ? "scale-50 opacity-0" : "scale-100 opacity-100"
            )}
            strokeWidth={1.8}
          />
          <Square
            fill="currentColor"
            className={cn(
              "ease-standard col-start-1 row-start-1 size-3 transition-[opacity,transform] duration-(--duration-select) motion-reduce:transition-none",
              generating ? "scale-100 opacity-100" : "scale-50 opacity-0"
            )}
            strokeWidth={1.8}
          />
        </span>
      </Button>
    </PromptInputAction>
  )
}
