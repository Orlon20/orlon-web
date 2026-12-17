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
import { DEEPSEEK_1214_CHAT } from "@/lib/orlon/deepseek-1214"
import {
  canFocusUnprompted,
  PromptInput,
  PromptInputAction,
  PromptInputActions,
  PromptInputTextarea,
} from "@/components/prompt-kit/prompt-input"
import { Button } from "@/components/ui/button"
import RubberSegment from "@/components/ui/rubber-segment"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { cn } from "@/lib/utils"
import { dismissKeyboard } from "@/lib/viewport"
import { FileImage, Loader2, Mic, X } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from "react"
import type { BuildMode } from "./create3d-view"

/**
 * The chat composer, set up for 3D: same surface, controls and send button,
 * with a reference picture and a quality choice instead of files and search.
 */
const MODES: Record<BuildMode, { label: string; short: string; body: string }> = {
  fast: { label: "Fast", short: "Fast", body: "One quick pass" },
  balanced: {
    label: "Balanced",
    short: "Balanced",
    body: "Build + visual check",
  },
  high: {
    label: "High quality",
    short: "High",
    body: "Finer detail + check",
  },
}

export function BuildQualityControl({
  mode,
  onMode,
  highLeft,
  disabled,
}: {
  mode: BuildMode
  onMode: (mode: BuildMode) => void
  highLeft: number | null
  disabled?: boolean
}) {
  const noHigh = highLeft === 0
  const items = (Object.keys(MODES) as BuildMode[])
    .filter((key) => !(key === "high" && noHigh))
    .map((key) => ({
      value: key,
      label:
        key === "high" && highLeft !== null && highLeft > 0
          ? `High · ${highLeft}`
          : MODES[key].short,
    }))

  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <div className="flex min-w-0 items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground shrink-0 font-medium">
          Build quality
        </span>
        <span className="text-muted-foreground truncate text-[11px]">
          {noHigh ? "Balanced · High used today" : MODES[mode].body}
        </span>
      </div>
      <RubberSegment
        items={items}
        value={noHigh && mode === "high" ? "balanced" : mode}
        disabled={disabled}
        onChange={(next) => {
          if (next === "fast" || next === "balanced" || next === "high") {
            onMode(next)
          }
        }}
        aria-label="3D build quality"
        className="w-full min-w-0"
        trackColor="var(--muted)"
        size="sm"
        radius={9}
        inset={2}
      />
    </div>
  )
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
              className="overflow-hidden px-3 pt-3 pb-1"
            >
              <div className="group/file border-border/60 bg-muted/30 relative w-[132px] overflow-hidden rounded-2xl border shadow-[0_1px_6px_-2px_rgb(0_0_0/0.06)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
                <img
                  src={picture}
                  alt="Reference picture"
                  loading="lazy"
                  decoding="async"
                  className="h-[96px] w-full object-cover"
                />
                <div className="border-border/50 bg-card flex h-8 items-center gap-1 border-t px-2">
                  <FileImage
                    className="text-muted-foreground size-3.5 shrink-0"
                    strokeWidth={1.6}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate text-[11px] leading-4 font-medium">
                    Reference
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onPicture(null)}
                  aria-label="Remove picture"
                  className="bg-background/85 text-muted-foreground hover:text-foreground border-border/70 focus-visible:ring-ring absolute top-1 right-1 z-10 grid size-6 place-items-center rounded-full border shadow-sm backdrop-blur-sm outline-none focus-visible:ring-[3px] pointer-coarse:size-9"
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
            "max-md:min-h-12 pointer-coarse:min-h-12 max-md:px-4",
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
                  excludeModelId={DEEPSEEK_1214_CHAT}
                  menuAlign={compact && isDesktop ? "end" : "start"}
                  extraControl={
                    showQuality ? (
                      <BuildQualityControl
                        mode={mode}
                        onMode={onMode}
                        highLeft={highLeft}
                        disabled={busy}
                      />
                    ) : undefined
                  }
                  className={cn(
                    "h-9 rounded-full transition-[background-color,color,scale] duration-(--duration-hover) active:scale-[0.97]",
                    COMPOSER_MODEL,
                    "max-md:h-11 pointer-coarse:h-11 max-md:max-w-full",
                    compact && "md:max-w-40"
                  )}
                />
              </div>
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
