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
  COMPOSER_COMPACT_LEFT,
  COMPOSER_COMPACT_MODEL,
  COMPOSER_COMPACT_TEXTAREA,
  COMPOSER_LEFT_CONTROLS,
  COMPOSER_MODEL,
  COMPOSER_RIGHT_CONTROLS,
  COMPOSER_SURFACE,
  COMPOSER_TEXTAREA,
} from "@/app/components/chat-input/composer-styles"
import { COMPOSER_CONTROL } from "@/app/components/chat-input/control-styles"
import { OruCompanion } from "@/app/components/chat-input/oru-companion"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { useCompactComposer } from "@/app/components/chat-input/use-compact-composer"
import { useImprovePrompt } from "@/app/components/chat-input/use-improve-prompt"
import { VoiceInput } from "@/app/components/chat-input/voice-input"
import type { MascotMood } from "@/components/icons/orlon-mascot"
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
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { cn } from "@/lib/utils"
import { ChevronDown, SlidersHorizontal, X } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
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
  mascotMood,
  allowCompact = true,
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
  /** Oru's pose while a build is on screen. */
  mascotMood?: MascotMood
  allowCompact?: boolean
  disabled?: boolean
}) {
  const [enterToSend] = useDevicePreference("enter-to-send")
  const isDesktop = !useBreakpoint(768)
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
  // The same resting shape as chat: phones keep the full two-row field; a
  // desktop home or workspace panel can rest as one row while the prompt fits.
  const compact = useCompactComposer(
    value,
    textareaRef,
    allowCompact && isDesktop && !picture && !speaking
  )

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (busy) return
    const images = clipboardImages(event.clipboardData)
    if (images.length === 0) return
    event.preventDefault()
    onPicture(preparePastedImages(images)[0] ?? null)
  }

  return (
    <div className="@container/composer w-full min-w-0">
      <PromptInput
        className={cn(
          COMPOSER_SURFACE,
          compact && COMPOSER_COMPACT
        )}
        maxHeight="min(200px, 28dvh)"
        value={value}
        onValueChange={onValueChange}
        onSubmit={!busy && canSend ? onSubmit : undefined}
        submitOnEnter={enterToSend}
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
          className={cn(
            COMPOSER_TEXTAREA,
            "max-md:min-h-12",
            compact && COMPOSER_COMPACT_TEXTAREA
          )}
          disabled={disabled}
        />
        <PromptInputActions
          className={cn(
            COMPOSER_ACTIONS,
            "max-md:items-center max-md:px-2 max-md:pt-0 max-md:pb-2",
            compact && "contents"
          )}
        >
          <div
            className={cn(
              COMPOSER_LEFT_CONTROLS,
              "max-md:flex-nowrap",
              compact && COMPOSER_COMPACT_LEFT
            )}
          >
            <div className="col-start-1 shrink-0 max-md:[&_button]:size-11">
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
            </div>
            <div className="col-start-3 min-w-0">
              <ModelSelector
                selectedModelId={modelId}
                setSelectedModelId={onModelChange}
                menuAlign={compact ? "end" : "start"}
                className={cn(
                  COMPOSER_CONTROL,
                  COMPOSER_MODEL,
                  "max-md:h-11 max-md:max-w-full",
                  compact && COMPOSER_COMPACT_MODEL
                )}
              />
            </div>
            {showQuality && (
              <div className={cn("col-start-4", compact && "ms-1")}>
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
              </div>
            )}
          </div>
          <div
            className={cn(
              COMPOSER_RIGHT_CONTROLS,
              "max-md:[&>button]:size-11",
              compact && "col-start-5 row-start-1 ps-1"
            )}
          >
            <VoiceInput
              value={value}
              onChange={onValueChange}
              focus={() => textareaRef.current?.focus()}
              disabled={busy || disabled}
              label="Voice prompt"
              onActiveChange={setSpeaking}
            />
            {!speaking && (
              <ComposerSendButton
                canSend={canSend}
                generating={busy}
                sendLabel="Build model"
                stopLabel="Stop building"
                onSend={onSubmit}
                onStop={onStop}
              />
            )}
          </div>
        </PromptInputActions>
        {mascotMood && <OruCompanion mood={mascotMood} />}
      </PromptInput>
    </div>
  )
}
