"use client"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { Loader2, Mic } from "lucide-react"
import { useEffect } from "react"
import { useDictation } from "./use-dictation"

/**
 * Voice typing for a plain text field.
 *
 * The chat composer has its own copy of this control, wired into its prompt
 * input. Create image, 3D Creator and Discover's search are ordinary inputs, so
 * they get this: the same hook, the same states, and the same behaviour, so
 * dictation works identically wherever a person types.
 *
 * Signed in, the microphone is transcribed by Orlon's own speech service.
 * Signed out, the browser's dictation is used where it exists.
 */
export function VoiceInput({
  value,
  onChange,
  focus,
  className,
  label = "Voice typing",
  disabled = false,
  onActiveChange,
}: {
  value: string
  onChange: (next: string) => void
  /** Called after text lands, so the field can put the caret at the end. */
  focus?: () => void
  className?: string
  label?: string
  disabled?: boolean
  /** Listening or transcribing, so the composer keeps the mic on screen. */
  onActiveChange?: (active: boolean) => void
}) {
  const { account } = useOrlonAccount()
  const dictation = useDictation({
    value,
    onValueChange: onChange,
    focusCaret: focus,
    signedIn: account.state === "signedIn",
  })
  const { isListening, isTranscribing, toggle } = dictation
  const active = isListening || isTranscribing
  useEffect(() => {
    onActiveChange?.(active)
  }, [active, onActiveChange])
  useEffect(() => () => onActiveChange?.(false), [onActiveChange])

  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={toggle}
      disabled={isTranscribing || (disabled && !isListening)}
      aria-label={isListening ? "Finish voice typing" : label}
      aria-pressed={isListening}
      data-recording={active ? "true" : "false"}
      className={cn(
        "text-muted-icon hover:bg-accent hover:text-foreground active:bg-selected size-9 shrink-0 rounded-full bg-transparent p-0 shadow-none transition-[background-color,color,scale] duration-(--duration-hover) active:scale-95 data-[recording=true]:bg-destructive/15 data-[recording=true]:text-destructive motion-reduce:transition-none",
        className
      )}
    >
      {isTranscribing ? (
        <Loader2 className="size-4 animate-spin" strokeWidth={1.8} />
      ) : active ? (
        <span aria-hidden className="size-2.5 rounded-[3px] bg-current" />
      ) : (
        <Mic className="size-[18px]" strokeWidth={1.8} />
      )}
    </Button>
  )
}
