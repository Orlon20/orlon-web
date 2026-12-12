"use client"

import { cn } from "@/lib/utils"
import CodeSlots from "./code-slots"

export type OneTimeCodeProps = {
  value: string
  onChange: (code: string) => void
  onComplete?: (code: string) => void
  status?: "idle" | "error" | "success"
  disabled?: boolean
  autoFocus?: boolean
  ariaLabel?: string
  inputId?: string
  /** Extra described-by target (e.g. an error message). */
  describedById?: string
  className?: string
  slotSize?: number
}

/**
 * Orlon's six-digit code field. Centered, theme-aware slots with paste and
 * one-time-code autofill; recovery codes keep the plain text input.
 */
export function OneTimeCode({
  value,
  onChange,
  onComplete,
  status = "idle",
  disabled = false,
  autoFocus = false,
  ariaLabel = "Authenticator code",
  inputId,
  describedById,
  className,
  slotSize = 40,
}: OneTimeCodeProps) {
  return (
    <div className={cn("flex w-full justify-center py-0.5", className)}>
      <CodeSlots
        length={6}
        value={value}
        onChange={onChange}
        onComplete={onComplete}
        status={status}
        disabled={disabled}
        autoFocus={autoFocus}
        ariaLabel={ariaLabel}
        inputId={inputId}
        describedById={describedById}
        slotSize={slotSize}
        gap={6}
        radius={12}
      />
    </div>
  )
}
