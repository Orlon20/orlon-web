"use client"

import { COMPOSER_SEND_BUTTON } from "@/app/components/chat-input/composer-styles"
import {
  PromptInputAction,
} from "@/components/prompt-kit/prompt-input"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ArrowUp, Square } from "lucide-react"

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
}: {
  canSend: boolean
  generating: boolean
  sendLabel: string
  stopLabel: string
  onSend: () => void
  onStop: () => void
}) {
  const ready = canSend && !generating

  return (
    <PromptInputAction tooltip={generating ? stopLabel : sendLabel}>
      <Button
        size="sm"
        type="button"
        className={COMPOSER_SEND_BUTTON}
        disabled={!generating && !canSend}
        // Keep the composer's text field focused on a tap. Moving focus to
        // the button used to close the keyboard, shift the composer, and
        // swallow the first click, so Send needed a second tap.
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse") event.preventDefault()
        }}
        onClick={generating ? onStop : onSend}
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
