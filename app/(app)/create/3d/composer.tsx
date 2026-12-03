"use client"

import { ButtonPlusMenu } from "@/app/components/chat-input/button-plus-menu"
import {
  clipboardImages,
  preparePastedImages,
} from "@/app/components/chat-input/clipboard-images"
import { ComposerSendButton } from "@/app/components/chat-input/composer-send-button"
import {
  COMPOSER_ACTIONS,
  COMPOSER_COMPACT,
  COMPOSER_COMPACT_EXTRA,
  COMPOSER_COMPACT_EXTRA_LEFT,
  COMPOSER_COMPACT_EXTRA_RIGHT,
  COMPOSER_COMPACT_TEXTAREA,
  COMPOSER_LEFT_CONTROLS,
  COMPOSER_MODEL,
  COMPOSER_RIGHT_CONTROLS,
  COMPOSER_SURFACE,
  COMPOSER_TEXTAREA,
} from "@/app/components/chat-input/composer-styles"
import { COMPOSER_CONTROL } from "@/app/components/chat-input/control-styles"
import { useImprovePrompt } from "@/app/components/chat-input/use-improve-prompt"
import { VoiceInput } from "@/app/components/chat-input/voice-input"
import { ModelSelector } from "@/components/common/model-selector/base"
import {
  PromptInput,
  PromptInputAction,
  PromptInputActions,
  PromptInputTextarea,
} from "@/components/prompt-kit/prompt-input"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { ChevronDown, SlidersHorizontal, X } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { TRANSITION_POP } from "@/lib/motion"
import { useReducedMotion } from "motion/react"
import { useRef, useState, type ClipboardEvent } from "react"
import type { BuildMode } from "./create3d-view"

/**
 * The chat composer, set up for 3D: same surface, controls and send button,
 * with a reference picture and a quality choice instead of files and search.
 */
const MODES: Record<BuildMode, { label: string; body: string }> = {
  fast: { label: "Fast", body: "One quick pass. Good for trying ideas." },
  balanced: {
    label: "Balanced",
    body: "Builds, then checks renders of the result and fixes what's off.",
  },
  high: {
    label: "High quality",
    body: "More parts and finer detail, then checked. Uses your daily allowance.",
  },
}

export function Create3DComposer({
  value,
  onValueChange,
  onSubmit,
  onStop,
  busy,
  placeholder,
  modelId,
  onModelChange,
  picture,
  onPicture,
  mode,
  onMode,
  showQuality,
  highLeft,
  disabled,
}: {
  value: string
  onValueChange: (value: string) => void
  onSubmit: () => void
  onStop: () => void
  busy: boolean
  placeholder: string
  modelId: string
  onModelChange: (id: string) => void
  picture: string | null
  onPicture: (file: File | null) => void
  mode: BuildMode
  onMode: (mode: BuildMode) => void
  showQuality: boolean
  /** High-quality builds left today, when Orlon reports it. */
  highLeft: number | null
  disabled?: boolean
}) {
  const { improve, canImprove, isImproving } = useImprovePrompt(
    value,
    onValueChange,
    "general",
    busy
  )
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [speaking, setSpeaking] = useState(false)
  const canSend = (value.trim().length > 0 || Boolean(picture)) && !disabled
  const noHigh = highLeft === 0
  // The same resting shape as chat: one row on a desktop while the prompt fits
  // a line and there is no picture to show above it.
  const compact = !picture && !busy && !value.includes("\n")
  // Nothing to build yet: the mic is the control. Dictation keeps it on screen.
  const showSend = !speaking && canSend
  const reduceMotion = useReducedMotion()

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (busy) return
    const images = clipboardImages(event.clipboardData)
    if (images.length === 0) return
    event.preventDefault()
    onPicture(preparePastedImages(images)[0] ?? null)
  }

  return (
    <div className="w-full">
      <PromptInput
        className={cn(
          COMPOSER_SURFACE,
          compact && (showQuality ? COMPOSER_COMPACT_EXTRA : COMPOSER_COMPACT)
        )}
        maxHeight="min(200px, 28dvh)"
        value={value}
        onValueChange={onValueChange}
        onSubmit={() => (busy ? undefined : canSend && onSubmit())}
      >
        <AnimatePresence initial={false}>
          {picture && (
            <motion.div
              key="picture"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden px-3 pt-2"
            >
              <div className="group/file relative inline-block">
                {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
                <img
                  src={picture}
                  alt="Reference picture"
                  className="border-border/60 size-14 rounded-xl border object-cover"
                />
                <button
                  type="button"
                  onClick={() => onPicture(null)}
                  aria-label="Remove picture"
                  className="bg-background/85 border-border/70 text-muted-foreground hover:text-foreground absolute top-1 right-1 grid size-5 place-items-center rounded-full border backdrop-blur-sm"
                >
                  <X className="size-2.5" strokeWidth={2.5} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <PromptInputTextarea
          ref={textareaRef}
          aria-label="Describe a 3D model"
          placeholder={placeholder}
          onPaste={handlePaste}
          className={cn(COMPOSER_TEXTAREA, compact && COMPOSER_COMPACT_TEXTAREA)}
          disabled={disabled}
        />
        <PromptInputActions className={cn(COMPOSER_ACTIONS, compact && "contents")}>
          <div className={cn(COMPOSER_LEFT_CONTROLS, compact && COMPOSER_COMPACT_EXTRA_LEFT)}>
            {/* The same "+" menu as chat: a picture to build from, the camera
              on phones, and Improve prompt. */}
            <ButtonPlusMenu
              imagesOnly
              single
              disabled={busy}
              fileAccept="image/jpeg,image/png,image/webp"
              imageAccept="image/jpeg,image/png,image/webp"
              onFilesAdded={(files) => onPicture(files[0] ?? null)}
              onImprove={improve}
              canImprove={canImprove}
              isImproving={isImproving}
            />
            <ModelSelector
              selectedModelId={modelId}
              setSelectedModelId={onModelChange}
              className={cn(COMPOSER_CONTROL, COMPOSER_MODEL, compact ? "max-md:min-w-[7rem] max-md:max-w-[7.5rem]" : "max-sm:max-w-[min(9rem,38vw)]")}
            />
            {showQuality && (
              <DropdownMenu>
                <PromptInputAction tooltip="Build mode">
                  <DropdownMenuTrigger asChild disabled={busy}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Build mode: ${MODES[mode].label}`}
                      className={cn(
                        COMPOSER_CONTROL,
                        "gap-1.5 px-3 max-sm:w-10 max-sm:px-0",
                        mode !== "balanced" &&
                          "border-ring/40 bg-accent dark:bg-accent"
                      )}
                    >
                      <SlidersHorizontal className="size-4" strokeWidth={1.8} />
                      <span className="max-sm:hidden">{MODES[mode].label}</span>
                      <ChevronDown
                        className="text-muted-foreground size-3.5 max-sm:hidden"
                        strokeWidth={1.8}
                      />
                    </Button>
                  </DropdownMenuTrigger>
                </PromptInputAction>
                <DropdownMenuContent side="top" align="start" className="w-72 max-w-[calc(100vw-1.5rem)]">
                  <DropdownMenuRadioGroup
                    value={mode}
                    onValueChange={(v) => onMode(v as BuildMode)}
                  >
                    {(Object.keys(MODES) as BuildMode[]).map((key) => (
                      <DropdownMenuRadioItem
                        key={key}
                        value={key}
                        disabled={key === "high" && noHigh}
                        className="flex-col items-start gap-0 py-2"
                      >
                        <span className="text-sm">{MODES[key].label}</span>
                        <span className="text-muted-foreground text-xs leading-snug">
                          {key === "high" && noHigh
                            ? "No high quality builds left today"
                            : MODES[key].body}
                        </span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          <div className={cn(COMPOSER_RIGHT_CONTROLS, compact && COMPOSER_COMPACT_EXTRA_RIGHT)}>
            <AnimatePresence initial={false} mode="popLayout">
              {showSend ? (
                <motion.div
                  key="send"
                  className="flex"
                  initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduceMotion ? undefined : { opacity: 0, scale: 0.9 }}
                  transition={TRANSITION_POP}
                >
                  <ComposerSendButton
                    canSend={canSend}
                    generating={busy}
                    sendLabel="Build model"
                    stopLabel="Stop building"
                    onSend={onSubmit}
                    onStop={onStop}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="mic"
                  className="flex"
                  initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduceMotion ? undefined : { opacity: 0, scale: 0.9 }}
                  transition={TRANSITION_POP}
                >
                  <VoiceInput
                    value={value}
                    onChange={onValueChange}
                    focus={() => textareaRef.current?.focus()}
                    disabled={busy || disabled}
                    label="Voice prompt"
                    onActiveChange={setSpeaking}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </PromptInputActions>
      </PromptInput>
    </div>
  )
}
