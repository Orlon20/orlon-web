"use client"

import { ButtonPlusMenu } from "@/app/components/chat-input/button-plus-menu"
import {
  clipboardImages,
  preparePastedImages,
} from "@/app/components/chat-input/clipboard-images"
import { ComposerSendButton } from "@/app/components/chat-input/composer-send-button"
import {
  COMPOSER_ACTIONS,
  COMPOSER_LEFT_CONTROLS,
  COMPOSER_MODEL,
  COMPOSER_RIGHT_CONTROLS,
  COMPOSER_SURFACE,
  COMPOSER_TEXTAREA,
  COMPOSER_VOICE_BUTTON,
} from "@/app/components/chat-input/composer-styles"
import { COMPOSER_CONTROL } from "@/app/components/chat-input/control-styles"
import { OruCompanion } from "@/app/components/chat-input/oru-companion"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { useCompactComposer } from "@/app/components/chat-input/use-compact-composer"
import { useDictation } from "@/app/components/chat-input/use-dictation"
import { useImprovePrompt } from "@/app/components/chat-input/use-improve-prompt"
import { VoiceWave } from "@/app/components/chat-input/voice-wave"
import type { MascotMood } from "@/components/icons/orlon-mascot"
import type { OruAccessory } from "@/lib/orlon/oru-preferences"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { ModelSelector } from "@/components/common/model-selector/base"
import {
  canFocusUnprompted,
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
import { dismissKeyboard } from "@/lib/viewport"
import { ChevronDown, Loader2, Mic, SlidersHorizontal, X } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from "react"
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
  mascotAccessory,
  onComposerActivity,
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
  mascotAccessory?: OruAccessory
  onComposerActivity?: () => void
  allowCompact?: boolean
  disabled?: boolean
}) {
  const [enterToSend] = useDevicePreference("enter-to-send")
  const isDesktop = !useBreakpoint(768)
  const { account } = useOrlonAccount()
  const { improve, canImprove, isImproving } = useImprovePrompt(
    value,
    onValueChange,
    "general",
    busy
  )
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const swipeDownRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const dragDepthRef = useRef(0)
  const [isDragging, setIsDragging] = useState(false)
  const dictation = useDictation({
    value,
    onValueChange,
    focusCaret: () => textareaRef.current?.focus(),
    signedIn: account.state === "signedIn",
  })
  const { isListening, isTranscribing, toggle: toggleDictation } = dictation
  const voiceActive = isListening || isTranscribing
  const canSend = (value.trim().length > 0 || Boolean(picture)) && !disabled
  const noHigh = highLeft === 0
  const effectiveMascotMood =
    voiceActive && (mascotMood === "idle" || mascotMood === "sleeping")
      ? "typing"
      : mascotMood
  // The same resting shape as chat: phones keep the full two-row field; a
  // desktop home or workspace panel can rest as one row while the prompt fits.
  const compact = useCompactComposer(
    value,
    textareaRef,
    allowCompact && isDesktop && !picture && !voiceActive
  )

  useEffect(() => {
    if (!canFocusUnprompted()) return
    const active = document.activeElement
    if (
      active &&
      active !== document.body &&
      active !== document.documentElement
    ) {
      return
    }
    textareaRef.current?.focus({ preventScroll: true })
  }, [])

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (busy) return
    const images = clipboardImages(event.clipboardData)
    if (images.length === 0) return
    event.preventDefault()
    onPicture(preparePastedImages(images)[0] ?? null)
  }

  const handleDragEnter = useCallback((event: DragEvent) => {
    event.preventDefault()
    dragDepthRef.current += 1
    if (event.dataTransfer.types.includes("Files")) {
      setIsDragging(true)
    }
  }, [])

  const handleDragOver = useCallback((event: DragEvent) => {
    event.preventDefault()
    if (event.dataTransfer.types.includes("Files")) {
      event.dataTransfer.dropEffect = "copy"
    }
  }, [])

  const handleDragLeave = useCallback((event: DragEvent) => {
    event.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDragging(false)
    }
  }, [])

  const handleDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault()
      dragDepthRef.current = 0
      setIsDragging(false)
      if (busy) return
      const file = event.dataTransfer.files[0]
      if (file) onPicture(file)
    },
    [busy, onPicture]
  )

  return (
    <div
      className="@container/composer relative w-full min-w-0"
      onPointerDown={(event) => {
        onComposerActivity?.()
        if (event.pointerType === "touch" && event.isPrimary) {
          swipeDownRef.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
          }
        }
      }}
      onPointerMove={(event) => {
        const swipe = swipeDownRef.current
        if (!swipe || event.pointerId !== swipe.id || event.pointerType !== "touch") return
        const dy = event.clientY - swipe.y
        const dx = Math.abs(event.clientX - swipe.x)
        if (dy > 28 && dy > dx * 1.4 && (textareaRef.current?.scrollTop ?? 0) <= 2) {
          swipeDownRef.current = null
          if (document.documentElement.dataset.keyboard === "open") {
            dismissKeyboard()
          }
        }
      }}
      onPointerUp={(event) => {
        if (swipeDownRef.current?.id === event.pointerId) swipeDownRef.current = null
      }}
      onPointerCancel={(event) => {
        if (swipeDownRef.current?.id === event.pointerId) swipeDownRef.current = null
      }}
      onKeyDown={() => onComposerActivity?.()}
      onClick={(event) => {
        onComposerActivity?.()
        if (
          event.target instanceof HTMLElement &&
          event.target.closest("button, a, input, textarea, [role='menu'], [role='button']")
        ) {
          return
        }
        textareaRef.current?.focus({ preventScroll: true })
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <PromptInput
        className={cn(
          COMPOSER_SURFACE,
          compact && "md:grid md:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] md:items-center md:rounded-[1.75rem] md:p-2",
          isDragging && "ring-ring/40 ring-1"
        )}
        maxHeight="min(200px, 28dvh)"
        value={value}
        onValueChange={(next) => {
          onComposerActivity?.()
          onValueChange(next)
        }}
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
            "max-md:min-h-12 max-md:px-4",
            compact && "md:col-start-2 md:row-start-1 md:min-h-9 md:min-w-0 md:px-4 md:py-1.5 md:placeholder:truncate",
            compact && voiceActive && "md:opacity-0"
          )}
          disabled={disabled}
        />
        <PromptInputActions
          className={cn(
            COMPOSER_ACTIONS,
            "max-md:items-center max-md:px-2 max-md:pt-0 max-md:pb-2",
            compact && "md:contents"
          )}
        >
          {voiceActive ? (
            <div
              className={cn(
                "min-w-0",
                compact && "md:col-span-4 md:row-start-1 md:flex md:items-center"
              )}
            >
              <VoiceWave
                analyser={dictation.analyser}
                startedAt={dictation.startedAt}
                transcribing={isTranscribing}
                onCancel={dictation.cancel}
              />
            </div>
          ) : (
            <div
              className={cn(
                COMPOSER_LEFT_CONTROLS,
                "max-md:flex-nowrap",
                compact && "md:contents md:[&>*]:row-start-1"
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
                  menuAlign={compact && isDesktop ? "end" : "start"}
                  className={cn(
                    "h-9 rounded-full transition-[background-color,color,scale] duration-(--duration-hover) active:scale-[0.97]",
                    COMPOSER_MODEL,
                    "max-md:h-11 max-md:max-w-full",
                    compact && "md:max-w-40"
                  )}
                />
              </div>
              {showQuality && (
                <div className={cn("col-start-4 shrink-0", compact && "md:ms-1")}>
                  <DropdownMenu>
                    <PromptInputAction tooltip="Build mode">
                      <DropdownMenuTrigger asChild disabled={busy}>
                        <Button
                          type="button"
                          variant="ghost"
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
          )}
          <div
            className={cn(
              COMPOSER_RIGHT_CONTROLS,
              "max-md:[&>button]:size-11",
              compact && "md:col-start-5 md:row-start-1 md:ps-2"
            )}
          >
            {value.length > 2000 && (
              <span
                aria-live="polite"
                className="text-muted-foreground/75 px-1 text-[11px] font-medium tabular-nums select-none"
                title={`${value.length.toLocaleString()} characters`}
              >
                {value.length.toLocaleString()}
              </span>
            )}
            <PromptInputAction
              tooltip={
                isListening
                  ? "Done"
                  : isTranscribing
                    ? "Transcribing"
                    : "Voice typing"
              }
            >
              <Button
                size="sm"
                variant="ghost"
                className={COMPOSER_VOICE_BUTTON}
                type="button"
                aria-label={
                  isListening ? "Finish voice typing" : "Voice typing"
                }
                aria-pressed={isListening}
                disabled={isTranscribing || (busy && !isListening) || disabled}
                onClick={toggleDictation}
                data-icon-motion={voiceActive ? "none" : "mic"}
                data-recording={voiceActive ? "true" : "false"}
              >
                {isTranscribing ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.8} />
                ) : voiceActive ? (
                  <span
                    aria-hidden
                    className="size-2.5 rounded-[3px] bg-current"
                  />
                ) : (
                  <Mic className="size-[18px]" strokeWidth={1.8} />
                )}
              </Button>
            </PromptInputAction>
            {!voiceActive && (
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
        {effectiveMascotMood && (
          <OruCompanion mood={effectiveMascotMood} accessory={mascotAccessory} />
        )}
      </PromptInput>
    </div>
  )
}
