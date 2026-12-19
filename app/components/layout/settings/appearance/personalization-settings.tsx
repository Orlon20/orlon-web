"use client"

import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  INSTRUCTION_LIMITS,
  useDeviceValue,
  writeDeviceValue,
} from "@/lib/user-preference-store/device-values"
import { cn } from "@/lib/utils"
import { useCallback, useEffect, useId, useRef, useState } from "react"
import { Group, SETTINGS_PAGE } from "../account/shared"
import { AdaptiveProfileSettings } from "../account/adaptive-profile-settings"
import { useAccountMemory } from "../account/memory-settings"
import { ToggleRow } from "./interaction-preferences"

/**
 * Custom instructions: what Orlon should call the person, what it should know
 * about them, and how they like answers. Saved on this device and sent with
 * every message as the person's own instructions; the latest message still
 * wins when the two disagree.
 */
export function PersonalizationSettings() {
  const { account } = useOrlonAccount()
  const username = account.state === "signedIn" ? account.user.username : null
  const memory = useAccountMemory(username)
  const [enabled, setEnabled] = useDeviceValue("instructions-enabled", "on")
  const on = enabled !== "off"

  return (
    <div className={SETTINGS_PAGE}>
      <Group
        label="Custom instructions"
        footer="Saved on this device and sent with each message. Orlon follows them unless a message asks for something different."
      >
        <ToggleRow
          title="Use custom instructions"
          description="Apply what you write below to every new reply."
          checked={on}
          onChange={(value) => setEnabled(value ? "on" : "off")}
        />
        <Field
          name="instructions-name"
          label="What should Orlon call you?"
          placeholder="Your name or nickname"
          limit={INSTRUCTION_LIMITS.name}
          disabled={!on}
        />
        <Field
          name="instructions-about"
          label="What should Orlon know about you?"
          placeholder="Your work, interests, where you are, what you're learning"
          limit={INSTRUCTION_LIMITS.about}
          disabled={!on}
          multiline
        />
        <Field
          name="instructions-style"
          label="How should Orlon respond?"
          placeholder="For example: brief and direct, use metric units, explain code step by step"
          limit={INSTRUCTION_LIMITS.style}
          disabled={!on}
          multiline
        />
      </Group>
      {username && memory.data && (
        <AdaptiveProfileSettings accountKey={username} memoryEnabled={memory.data.enabled} />
      )}
    </div>
  )
}

/**
 * One instruction field. It edits a local draft and saves shortly after
 * typing stops (and on blur, and when Settings closes), so typing never
 * re-renders the chat on every key and nothing typed is lost.
 */
function Field({
  name,
  label,
  placeholder,
  limit,
  disabled,
  multiline = false,
}: {
  name: "instructions-name" | "instructions-about" | "instructions-style"
  label: string
  placeholder: string
  limit: number
  disabled: boolean
  multiline?: boolean
}) {
  const id = useId()
  const countId = `${id}-count`
  const [saved] = useDeviceValue(name)
  const [draft, setDraft] = useState<string | null>(null)
  const pending = useRef<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const value = draft ?? saved
  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    if (pending.current === null) return
    writeDeviceValue(name, pending.current.trim())
    pending.current = null
  }, [name])
  const edit = (next: string) => {
    setDraft(next)
    pending.current = next
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 500)
  }
  const commit = () => {
    flush()
    setDraft(null)
  }
  // Closing Settings (Escape, the close button) unmounts without a blur.
  useEffect(() => flush, [flush])
  const near = value.length > limit * 0.85

  return (
    <div className={cn("flex flex-col gap-2 px-4 py-3.5", disabled && "opacity-60")}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {near && (
          <span id={countId} className="text-muted-foreground text-xs tabular-nums">
            {value.length}/{limit}
          </span>
        )}
      </div>
      {multiline ? (
        <Textarea
          id={id}
          value={value}
          disabled={disabled}
          maxLength={limit}
          placeholder={placeholder}
          aria-describedby={near ? countId : undefined}
          onChange={(event) => edit(event.target.value)}
          onBlur={commit}
          className="bg-background min-h-24 resize-y text-base leading-6 md:text-sm"
        />
      ) : (
        <Input
          id={id}
          value={value}
          disabled={disabled}
          maxLength={limit}
          placeholder={placeholder}
          aria-describedby={near ? countId : undefined}
          onChange={(event) => edit(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur()
          }}
          className="bg-background h-10 text-base pointer-coarse:min-h-11 md:text-sm"
        />
      )}
    </div>
  )
}
