"use client"

import { ComposerSendButton } from "@/app/components/chat-input/composer-send-button"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import {
  COMPOSER_ACTIONS,
  COMPOSER_COMPACT,
  COMPOSER_COMPACT_LEFT,
  COMPOSER_COMPACT_TEXTAREA,
  COMPOSER_LEFT_CONTROLS,
  COMPOSER_MODEL,
  COMPOSER_RIGHT_CONTROLS,
  COMPOSER_SURFACE,
  COMPOSER_TEXTAREA,
  COMPOSER_VOICE_BUTTON,
} from "@/app/components/chat-input/composer-styles"
import { COMPOSER_CONTROL } from "@/app/components/chat-input/control-styles"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { ModelSelector } from "@/components/common/model-selector/base"
import {
  canFocusUnprompted,
  PromptInput,
  PromptInputAction,
  PromptInputActions,
  PromptInputTextarea,
} from "@/components/prompt-kit/prompt-input"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { composerPrediction } from "@/lib/composer-predictions"
import { TRANSITION_POP } from "@/lib/motion"
import { fetchClient } from "@/lib/fetch"
import { useModel } from "@/lib/model-store/provider"
import { getModelInfo } from "@/lib/models"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  ORLON_ATTACHMENT_LIMIT,
  ORLON_FILE_ACCEPT,
  ORLON_IMAGE_ACCEPT,
  pastedTextFile,
  validateOrlonFiles,
} from "@/lib/orlon/attachments"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { dismissKeyboardWithin, isTouchUI } from "@/lib/viewport"
import { CornerDownRight, ListPlus, Loader2, Mic, X } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ButtonPlusMenu } from "./button-plus-menu"
import { ButtonSearch } from "./button-search"
import { clipboardImages, preparePastedImages } from "./clipboard-images"
import { FileList } from "./file-list"
import { useDictation } from "./use-dictation"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { VoiceWave } from "./voice-wave"

type ChatInputProps = {
  value: string
  onValueChange: (value: string) => void
  onSend: () => Promise<boolean>
  imageReference: { src: string; label: string } | null
  onRemoveImageReference: () => void
  onImageLibrary: () => void
  isSubmitting?: boolean
  hasMessages?: boolean
  files: File[]
  onFileUpload: (files: File[]) => void
  onFileRemove: (file: File) => void
  onSelectModel: (model: string) => void
  selectedModel: string
  isUserAuthenticated: boolean
  stop: () => void
  status?: "submitted" | "streaming" | "ready" | "error"
  setEnableSearch: (enabled: boolean) => void
  enableSearch: boolean
  queuedMessages?: { id: string; text: string }[]
  onQueueMessage?: () => boolean
  onRemoveQueued?: (id: string) => void
  onEditQueued?: (id: string) => void
}

export function ChatInput({
  value,
  onValueChange,
  onSend,
  imageReference,
  onRemoveImageReference,
  onImageLibrary,
  isSubmitting,
  files,
  onFileUpload,
  onFileRemove,
  onSelectModel,
  selectedModel,
  isUserAuthenticated,
  stop,
  status,
  setEnableSearch,
  enableSearch,
  queuedMessages,
  onQueueMessage,
  onRemoveQueued,
  onEditQueued,
}: ChatInputProps) {
  // The live catalog first (Orlon's models aren't in the static list).
  const { models: catalogModels } = useModel()
  const selectModelConfig =
    catalogModels.find((m) => m.id === selectedModel) ??
    getModelInfo(selectedModel)
  const hasSearchSupport = Boolean(selectModelConfig?.webSearch)
  const isOnlyWhitespace = (text: string) => !/[^\s]/.test(text)
  const isGenerating =
    isSubmitting || status === "submitted" || status === "streaming"
  const canSend = !isOnlyWhitespace(value) || files.length > 0
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [enterToSend] = useDevicePreference("enter-to-send")
  const [attachPastes] = useDevicePreference("attach-long-pastes")
  const [isDragging, setIsDragging] = useState(false)
  const dragDepthRef = useRef(0)

  const { account } = useOrlonAccount()
  const { preferences } = useUserPreferences()
  const dismissAfterSend = preferences.dismissKeyboardAfterSend === true
  const dictation = useDictation({
    value,
    onValueChange,
    focusCaret: () => textareaRef.current?.focus(),
    signedIn: account.state === "signedIn",
  })
  const { isListening, isTranscribing, toggle: toggleDictation } = dictation
  const voiceActive = isListening || isTranscribing
  const [typedValue, setTypedValue] = useState<string | null>(null)
  // ChatGPT-style single row on desktop ([+] input [model] [mic] [send]) while
  // the message fits on one line; the two-row layout once it wraps, a file
  // or reference is attached, or voice input runs. The switch back waits for
  // the text to shrink a little below where it wrapped, so it never flickers
  // at the exact edge.
  const isDesktop = !useBreakpoint(768)
  const [wrappedAt, setWrappedAt] = useState<number | null>(null)
  const oneLineHeight = useRef<number | null>(null)
  const hasAttachments = files.length > 0 || Boolean(imageReference)
  const compact =
    wrappedAt === null && !hasAttachments && !value.includes("\n")
  // Nothing to send yet: the mic is the control. While dictating it stays on
  // screen, because it is also the way to stop.
  const showSend = !voiceActive && (canSend || isGenerating)
  const reduceMotion = useReducedMotion()
  useEffect(() => {
    const field = textareaRef.current
    if (!field) return
    if (wrappedAt !== null) {
      if (!value || (value.length < wrappedAt - 4 && !value.includes("\n")))
        setWrappedAt(null)
      return
    }
    if (!compact) return
    if (!value) {
      oneLineHeight.current = field.scrollHeight
      return
    }
    const base = oneLineHeight.current ?? field.scrollHeight
    if (field.scrollHeight > base + 6) setWrappedAt(value.length)
  }, [value, compact, wrappedAt])

  const [atEnd, setAtEnd] = useState(false)
  const [focused, setFocused] = useState(false)
  const suggestion = preferences.promptSuggestions && focused && atEnd &&
    !voiceActive && !isGenerating && files.length === 0 &&
    typedValue === value ? composerPrediction(value) : null

  const updateCaret = (field: HTMLTextAreaElement) =>
    setAtEnd(field.selectionStart === field.value.length && field.selectionEnd === field.value.length)

  const acceptPrediction = useCallback(() => {
    if (!suggestion) return
    setTypedValue(null)
    const next = value + suggestion
    onValueChange(next)
    requestAnimationFrame(() => {
      const field = textareaRef.current
      field?.focus({ preventScroll: true })
      field?.setSelectionRange(next.length, next.length)
    })
  }, [suggestion, value, onValueChange])

  const [isImproving, setIsImproving] = useState(false)
  const canImprove = !isOnlyWhitespace(value) && !isGenerating && !isImproving
  const latestValueRef = useRef(value)
  useEffect(() => {
    latestValueRef.current = value
  }, [value])

  // Failures leave the original prompt untouched. A result is applied only if
  // the text is still the one that was sent, so typing during the request is kept.
  const handleImprove = useCallback(async () => {
    if (!canImprove) return
    const original = value
    setIsImproving(true)
    try {
      const response = await fetchClient("/api/improve", {
        method: "POST",
        body: JSON.stringify({ prompt: original }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || typeof data?.prompt !== "string") {
        toast({
          title: data?.error || "Couldn't improve that. Try again.",
          status: "error",
        })
        return
      }
      if (latestValueRef.current !== original) return
      onValueChange(data.prompt)
      // Arrives after a request, so it isn't a tap: don't raise the keyboard.
      if (canFocusUnprompted()) textareaRef.current?.focus()
    } catch {
      toast({ title: "Couldn't improve that. Try again.", status: "error" })
    } finally {
      setIsImproving(false)
    }
  }, [canImprove, onValueChange, value])

  const handleSend = useCallback(() => {
    if (isGenerating) {
      stop()
      return
    }

    if (isSubmitting || !canSend) {
      return
    }

    // The composer keeps focus while the request starts. Only after the
    // page has accepted the message do we close the keyboard, so a failed
    // send leaves the text and keyboard exactly where they were.
    void onSend()
      .then((sent) => {
        if (sent) {
          // Desktop keeps the caret where it is so the next message can be
          // typed immediately. Only a touch keyboard is dismissed.
          if (dismissAfterSend && isTouchUI()) {
            const composer =
              textareaRef.current ??
              document.querySelector<HTMLTextAreaElement>(
                'textarea[data-chat-composer]'
              )
            if (composer) dismissKeyboardWithin(composer)
          }
          return
        }
        if (isTouchUI()) textareaRef.current?.focus({ preventScroll: true })
      })
      .catch(() => {
        if (isTouchUI()) textareaRef.current?.focus({ preventScroll: true })
      })
  }, [canSend, dismissAfterSend, isGenerating, isSubmitting, onSend, stop])

  const canQueue =
    isGenerating &&
    Boolean(onQueueMessage) &&
    !isOnlyWhitespace(value) &&
    files.length === 0

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (suggestion && !e.nativeEvent.isComposing) {
        if (e.key === "Escape") setTypedValue(null)
        if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
          const field = textareaRef.current
          if (field?.selectionStart === value.length && field.selectionEnd === value.length) {
            e.preventDefault()
            acceptPrediction()
            return
          }
        }
      }
      if (
        e.key !== "Enter" || e.shiftKey || e.altKey ||
        e.nativeEvent.isComposing ||
        !(enterToSend || e.ctrlKey || e.metaKey)
      ) return
      if (canQueue && onQueueMessage) {
        e.preventDefault()
        onQueueMessage()
        return
      }
      if (!canSend || isGenerating || isSubmitting) return
      e.preventDefault()
      handleSend()
    },
    [acceptPrediction, canQueue, canSend, enterToSend, handleSend, isGenerating, isSubmitting, onQueueMessage, suggestion, value.length]
  )

  const handleFilesAdded = useCallback(
    (newFiles: File[]) => {
      const available = ORLON_ATTACHMENT_LIMIT - files.length

      if (available <= 0) {
        toast({
          title: `Attach up to ${ORLON_ATTACHMENT_LIMIT} files per message.`,
          status: "error",
        })
        return
      }

      const accepted = newFiles.slice(0, available)
      if (accepted.length < newFiles.length) {
        toast({
          title: `Attach up to ${ORLON_ATTACHMENT_LIMIT} files per message.`,
          status: "error",
        })
      }

      if (isSupabaseEnabled) {
        onFileUpload(accepted)
        return
      }

      const errors = validateOrlonFiles(accepted)
      if (errors.length > 0) {
        toast({
          title:
            errors.length === 1 ? errors[0] : "Some files couldn't be attached",
          description:
            errors.length > 1
              ? errors
                  .slice(1)
                  .map((error) => error.replace(/^[^:]+:\s*/, ""))
                  .join(" ")
              : undefined,
          status: "error",
        })
      }

      const valid = accepted.filter(
        (file) => !errors.some((error) => error.startsWith(`${file.name}:`))
      )
      if (valid.length > 0) {
        onFileUpload(valid)
      }
    },
    [files.length, onFileUpload]
  )

  const handlePaste = useCallback(
    (event: React.ClipboardEvent) => {
      const clipboard = event.clipboardData
      if (!clipboard) return
      const images = clipboardImages(clipboard)
      if (images.length === 0) {
        if (!attachPastes || files.length >= ORLON_ATTACHMENT_LIMIT) return
        let mode: string | undefined
        try {
          const editor = JSON.parse(clipboard.getData("vscode-editor-data") || "null")
          if (typeof editor?.mode === "string") mode = editor.mode
        } catch {}
        const file = pastedTextFile(clipboard.getData("text/plain"), mode)
        if (!file) return
        event.preventDefault()
        handleFilesAdded([file])
        return
      }

      const canAttachImages = isUserAuthenticated || !isSupabaseEnabled
      if (!canAttachImages) {
        event.preventDefault()
        return
      }

      // Keep the browser from also pasting the image as text/HTML.
      event.preventDefault()
      handleFilesAdded(preparePastedImages(images))
    },
    [attachPastes, files.length, handleFilesAdded, isUserAuthenticated]
  )

  const handleDragEnter = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    dragDepthRef.current += 1
    if (event.dataTransfer.types.includes("Files")) {
      setIsDragging(true)
    }
  }, [])

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    if (event.dataTransfer.types.includes("Files")) {
      event.dataTransfer.dropEffect = "copy"
    }
  }, [])

  const handleDragLeave = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDragging(false)
    }
  }, [])

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault()
      dragDepthRef.current = 0
      setIsDragging(false)

      if (event.dataTransfer.files.length > 0) {
        handleFilesAdded(Array.from(event.dataTransfer.files))
      }
    },
    [handleFilesAdded]
  )

  // Intelligent UI pieces (choices, draft revisions) fill the composer; the
  // person still reviews and sends. Text is capped, and only ever text.
  const valueRef = useRef(value)
  useEffect(() => {
    valueRef.current = value
  }, [value])
  useEffect(() => {
    const onCompose = (event: Event) => {
      const text = (event as CustomEvent<unknown>).detail
      if (typeof text !== "string" || !text.trim()) return
      // An unsent draft is kept; the new text goes after it.
      const draft = valueRef.current.trimEnd()
      onValueChange(
        draft ? `${draft}\n\n${text.slice(0, 2000)}` : text.slice(0, 2000)
      )
      requestAnimationFrame(() => {
        const el = textareaRef.current
        if (!el) return
        if (canFocusUnprompted()) el.focus()
        el.setSelectionRange(el.value.length, el.value.length)
      })
    }
    window.addEventListener("orlon:compose", onCompose)
    return () => window.removeEventListener("orlon:compose", onCompose)
  }, [onValueChange])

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

  useMemo(() => {
    if (!hasSearchSupport && enableSearch) {
      setEnableSearch?.(false)
    }
  }, [hasSearchSupport, enableSearch, setEnableSearch])

  return (
    <div
      className="relative w-full min-w-0"
      onClick={(event) => {
        // Do not steal focus back from a menu, file picker or model button.
        const target = event.target as HTMLElement
        if (target.closest("button, a, input, textarea, [role='menu']")) return
        textareaRef.current?.focus({ preventScroll: true })
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {suggestion && (
        <button
          type="button"
          aria-label={`Accept suggestion: ${suggestion.trim()}`}
          onPointerDown={(event) => event.preventDefault()}
          onClick={acceptPrediction}
          className="border-border/70 bg-popover text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring animate-in fade-in-0 slide-in-from-bottom-1 absolute bottom-full left-3 z-20 mb-2 flex h-8 max-w-[calc(100%-4rem)] min-w-0 items-center gap-2 rounded-lg border px-2.5 text-left text-xs outline-none duration-150 focus-visible:ring-[3px] motion-reduce:animate-none"
        >
          <span className="truncate">{suggestion.trim()}</span>
          <kbd className="bg-muted border-border/70 hidden shrink-0 rounded border px-1 py-px font-sans text-[10px] [@media(pointer:fine)]:inline">
            Tab
          </kbd>
        </button>
      )}
      {queuedMessages && queuedMessages.length > 0 && (
        <div
          aria-label="Queued messages"
          className="mb-2 flex flex-col gap-1 px-1"
        >
          {queuedMessages.map((item) => (
            <div
              key={item.id}
              className="border-border/60 bg-card/85 flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs"
            >
              <CornerDownRight
                aria-hidden
                className="text-muted-icon size-3.5 shrink-0"
                strokeWidth={1.8}
              />
              <span className="text-muted-foreground shrink-0 font-medium">
                Queued
              </span>
              <button
                type="button"
                onClick={() => onEditQueued?.(item.id)}
                title="Edit queued message"
                className="text-foreground/90 hover:text-foreground min-w-0 flex-1 truncate text-left transition-colors"
              >
                {item.text}
              </button>
              <button
                type="button"
                onClick={() => onRemoveQueued?.(item.id)}
                aria-label="Cancel queued message"
                className="text-muted-icon hover:bg-accent hover:text-foreground grid size-5 shrink-0 place-items-center rounded-md transition-colors"
              >
                <X className="size-3.5" strokeWidth={1.8} />
              </button>
            </div>
          ))}
        </div>
      )}
      <PromptInput
        className={cn(
          COMPOSER_SURFACE,
          compact && COMPOSER_COMPACT,
          isDragging && "ring-ring/40 ring-1"
        )}
        maxHeight="min(200px, 28dvh)"
        value={value}
        onValueChange={onValueChange}
      >
        {imageReference && files.length === 0 && (
          <div className="px-3 pt-2">
            <div className="bg-muted/40 border-border/60 flex w-fit max-w-full items-center gap-2 rounded-xl border p-1 pr-2 pl-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element -- proxied reference */}
              <img src={imageReference.src} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
              <span className="text-sm">{imageReference.label}</span>
              <Button type="button" variant="ghost" size="icon" className="size-8 rounded-lg" aria-label="Remove reference image" onClick={onRemoveImageReference}>
                <X className="size-4" />
              </Button>
            </div>
          </div>
        )}
        <FileList files={files} onFileRemove={onFileRemove} />
        <PromptInputTextarea
          ref={textareaRef}
          aria-label="Message Orlon"
          placeholder="Ask anything"
          data-chat-composer=""
          onKeyDown={handleKeyDown}
          onFocus={(event) => { setFocused(true); updateCaret(event.currentTarget) }}
          onBlur={() => setFocused(false)}
          onSelect={(event) => updateCaret(event.currentTarget)}
          onCompositionStart={() => setTypedValue(null)}
          onInput={(event) => {
            const field = event.currentTarget
            const input = event.nativeEvent as InputEvent
            const typing = !input.isComposing &&
              (!input.inputType || input.inputType === "insertText" || input.inputType === "deleteContentBackward")
            setTypedValue(typing ? field.value : null)
            updateCaret(field)
          }}
          onPaste={handlePaste}
          className={cn(
            COMPOSER_TEXTAREA,
            compact && COMPOSER_COMPACT_TEXTAREA,
            // Still mounted, still focused, just hidden behind the wave.
            compact && voiceActive && "opacity-0"
          )}
        />
        <PromptInputActions className={cn(COMPOSER_ACTIONS, compact && "contents")}>
          {voiceActive ? (
            <div
              className={cn(
                "min-w-0",
                compact && "col-span-4 row-start-1 flex items-center"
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
            <div className={cn(COMPOSER_LEFT_CONTROLS, compact && COMPOSER_COMPACT_LEFT)}>
              <ButtonPlusMenu
                onFilesAdded={handleFilesAdded}
                onImageLibrary={onImageLibrary}
                fileAccept={
                  isSupabaseEnabled
                    ? ".txt,.md,image/jpeg,image/png,image/gif,image/webp,image/svg,image/heic,image/heif"
                    : ORLON_FILE_ACCEPT
                }
                imageAccept={ORLON_IMAGE_ACCEPT}
                onImprove={handleImprove}
                canImprove={canImprove}
                isImproving={isImproving}
                disabled={isGenerating}
              />
              <ModelSelector
                selectedModelId={selectedModel}
                setSelectedModelId={onSelectModel}
                // Single-line on desktop puts this on the right of the composer.
                menuAlign={compact && isDesktop ? "end" : "start"}
                className={cn(COMPOSER_CONTROL, COMPOSER_MODEL, compact && "max-md:max-w-[7.5rem]")}
              />
              {hasSearchSupport ? (
                <ButtonSearch
                  isSelected={enableSearch}
                  onToggle={setEnableSearch}
                  isAuthenticated={isUserAuthenticated}
                />
              ) : null}
            </div>
          )}
          <div className={cn(COMPOSER_RIGHT_CONTROLS, compact && "col-start-5 row-start-1")}>
            {/* At rest there is nothing to send, so the mic is the only control.
                The first character swaps in the send button. */}
            {value.length > 2000 && (
              <span
                aria-live="polite"
                className="text-muted-foreground/75 px-1 text-[11px] font-medium tabular-nums select-none"
                title={`${value.length.toLocaleString()} characters`}
              >
                {value.length.toLocaleString()}
              </span>
            )}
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
                    canSend={canSend && !isSubmitting}
                    generating={isGenerating}
                    sendLabel="Send message"
                    stopLabel="Stop generating"
                    onSend={handleSend}
                    onStop={stop}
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
                    disabled={isTranscribing}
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
                </motion.div>
              )}
            </AnimatePresence>
            {canQueue && onQueueMessage && (
              <PromptInputAction tooltip="Queue next message (Enter)">
                <Button
                  size="sm"
                  variant="ghost"
                  className={COMPOSER_VOICE_BUTTON}
                  type="button"
                  aria-label="Queue next message"
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => onQueueMessage()}
                >
                  <ListPlus className="size-[18px]" strokeWidth={1.8} />
                </Button>
              </PromptInputAction>
            )}
          </div>
        </PromptInputActions>
      </PromptInput>
    </div>
  )
}
