"use client"

import { ComposerSendButton } from "@/app/components/chat-input/composer-send-button"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import {
  COMPOSER_ACTIONS,
  COMPOSER_LEFT_CONTROLS,
  COMPOSER_MODEL,
  COMPOSER_RIGHT_CONTROLS,
  COMPOSER_SURFACE,
  COMPOSER_TEXTAREA,
  COMPOSER_VOICE_BUTTON,
} from "@/app/components/chat-input/composer-styles"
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
import { fetchClient } from "@/lib/fetch"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useChatSession } from "@/lib/chat-store/session/provider"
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
import { dismissKeyboard, dismissKeyboardWithin, isTouchUI } from "@/lib/viewport"
import {
  CornerDownRight,
  FileImage,
  ListPlus,
  Loader2,
  Mic,
  X,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { ButtonPlusMenu } from "./button-plus-menu"
import { ButtonSearch } from "./button-search"
import { clipboardImages, preparePastedImages } from "./clipboard-images"
import { FileList } from "./file-list"
import { useCompactComposer } from "./use-compact-composer"
import { useSmoothHeight } from "./use-smooth-height"
import { useDictation } from "./use-dictation"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { VoiceWave } from "./voice-wave"
import { type MascotMood } from "@/components/icons/orlon-mascot"
import { OruCompanion } from "./oru-companion"
import { PageDropZone } from "./page-drop-zone"
import { shouldRedirectToComposer } from "@/lib/chat/type-anywhere"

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
  mascotMood?: MascotMood
  onComposerActivity?: () => void
  hideSuggestion?: boolean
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
  mascotMood,
  onComposerActivity,
  hideSuggestion,
}: ChatInputProps) {
  const { copy, controls, language } = useChatLanguage()
  // The live catalog first (Orlon's models aren't in the static list).
  const { models: catalogModels } = useModel()
  const { chatId } = useChatSession()
  const { getChatById } = useChats()
  // While a saved chat is still loading, selectedModel is only the default
  // fallback. The selector must not paint that default as the chosen model.
  const modelPending = chatId ? !getChatById(chatId) : false
  const selectModelConfig =
    catalogModels.find((m) => m.id === selectedModel) ??
    getModelInfo(selectedModel)
  const hasSearchSupport = Boolean(selectModelConfig?.webSearch)
  const isOnlyWhitespace = (text: string) => !/[^\s]/.test(text)
  const isGenerating =
    isSubmitting || status === "submitted" || status === "streaming"
  const canSend = !isOnlyWhitespace(value) || files.length > 0
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Type anywhere: a printable key pressed while nothing editable has focus
  // (after clicking into a reply, say) goes to the composer instead of
  // being lost. Mouse and trackpad only; phones tie typing to a field.
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!shouldRedirectToComposer(event)) return
      if (document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"]')) return
      const field = textareaRef.current
      if (!field || field.disabled || document.activeElement === field) return
      field.focus({ preventScroll: true })
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])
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
  const isDesktop = !useBreakpoint(768)
  const router = useRouter()
  const swipeDownRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const hasAttachments = files.length > 0 || Boolean(imageReference)
  const composerRef = useRef<HTMLDivElement>(null)
  const surfaceRef = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    surfaceRef.current =
      composerRef.current?.querySelector("[data-composer-surface]") ?? null
  }, [])
  useSmoothHeight(surfaceRef)
  const compact = useCompactComposer(value, textareaRef, isDesktop && !hasAttachments)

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
      // Up in an empty composer edits your last message, the way chat apps
      // do: it opens that message's own editor, so nothing else changes.
      if (
        e.key === "ArrowUp" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey &&
        !e.nativeEvent.isComposing && value.length === 0 && files.length === 0 &&
        !isGenerating && !isSubmitting
      ) {
        const edits = document.querySelectorAll<HTMLButtonElement>(
          'button[data-edit-message]:not(:disabled)'
        )
        const last = edits[edits.length - 1]
        if (last) {
          e.preventDefault()
          last.click()
          return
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
    [acceptPrediction, canQueue, canSend, enterToSend, files.length, handleSend, isGenerating, isSubmitting, onQueueMessage, suggestion, value.length]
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

  useEffect(() => {
    if (!hasSearchSupport && enableSearch) {
      setEnableSearch?.(false)
    }
  }, [hasSearchSupport, enableSearch, setEnableSearch])

  const effectiveMascotMood =
    voiceActive && (mascotMood === "idle" || mascotMood === "sleeping")
      ? "typing"
      : mascotMood

  return (
    <div
      ref={composerRef}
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
        // Do not steal focus back from a menu, file picker or model button.
        const target = event.target as HTMLElement
        if (target.closest("button, a, input, textarea, [role='menu']")) return
        textareaRef.current?.focus({ preventScroll: true })
      }}
      data-composer-drop=""
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <PageDropZone onFiles={handleFilesAdded} />
      {suggestion && !hideSuggestion && (
        <button
          type="button"
          aria-label={`Accept suggestion: ${suggestion.trim()}`}
          aria-keyshortcuts="Tab"
          onPointerDown={(event) => event.preventDefault()}
          onClick={acceptPrediction}
          className="border-border/70 bg-popover text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring animate-in fade-in-0 slide-in-from-bottom-1 absolute bottom-full left-3 z-20 mb-2 flex h-8 max-w-[calc(100%-4rem)] min-w-0 items-center gap-2 rounded-lg border px-2.5 text-left text-xs outline-none duration-150 focus-visible:ring-[3px] motion-reduce:animate-none max-md:min-h-11 pointer-coarse:min-h-11"
        >
          <span className="truncate">{suggestion.trim()}</span>
          <kbd className="bg-muted border-border/70 hidden shrink-0 rounded border px-1 py-px font-sans text-[10px] [@media(pointer:fine)]:inline">
            Tab
          </kbd>
        </button>
      )}
      {queuedMessages && queuedMessages.length > 0 && (
        // A tray tucked behind the composer's top edge, so the queued message
        // reads as part of the composer rather than a separate floating card.
        <div
          role="list"
          aria-label={controls.queued}
          className="animate-in fade-in-0 slide-in-from-bottom-1 relative z-0 mx-4 -mb-3 overflow-hidden rounded-t-[18px] border border-b-0 border-(--edge) bg-(--chip) pb-3 duration-(--duration-dialog) motion-reduce:animate-none md:mx-5"
        >
          {queuedMessages.map((item, index) => (
            <div
              key={item.id}
              role="listitem"
              className={cn(
                "flex h-10 items-center gap-2.5 ps-3.5 pe-1.5 text-[13px]",
                index > 0 && "border-t border-(--edge)"
              )}
            >
              <CornerDownRight
                aria-hidden
                className="text-muted-icon size-3.5 shrink-0"
                strokeWidth={1.8}
              />
              <span className="text-muted-foreground shrink-0">
                {queuedMessages.length > 1 ? `Next ${index + 1}` : "Next"}
              </span>
              <button
                type="button"
                onClick={() => onEditQueued?.(item.id)}
                title={controls.editQueued}
                className="text-foreground/90 hover:text-foreground focus-visible:ring-ring min-w-0 flex-1 truncate rounded-md text-left transition-colors duration-(--duration-hover) outline-none focus-visible:ring-2"
              >
                {item.text}
              </button>
              <button
                type="button"
                onClick={() => onRemoveQueued?.(item.id)}
                aria-label={controls.cancelQueued}
                className="text-muted-icon hover:text-foreground focus-visible:ring-ring grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-(--duration-hover) outline-none hover:bg-(--chip-hover) focus-visible:ring-2 max-md:size-11 pointer-coarse:size-11"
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
          compact && "md:grid md:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] md:items-center md:rounded-[1.75rem] md:p-1.5",
          isDragging && "ring-ring/40 ring-1"
        )}
        maxHeight="min(200px, 28dvh)"
        value={value}
        onValueChange={onValueChange}
      >
        {imageReference && files.length === 0 && (
          <div className="px-3 pt-3 pb-1">
            <div className="group/file border-border/60 bg-muted/30 relative w-[132px] overflow-hidden rounded-2xl border shadow-[0_1px_6px_-2px_rgb(0_0_0/0.06)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- proxied reference */}
              <img
                src={imageReference.src}
                alt=""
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
                  {imageReference.label}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="bg-background/85 text-muted-foreground hover:text-foreground border-border/70 absolute top-1 right-1 z-10 grid size-6 place-items-center rounded-full border shadow-sm backdrop-blur-sm max-md:size-11 pointer-coarse:size-9"
                aria-label={controls.removeReference}
                onClick={onRemoveImageReference}
              >
                <X className="size-2.5" strokeWidth={2.5} />
              </Button>
            </div>
          </div>
        )}
        <FileList files={files} onFileRemove={onFileRemove} />
        <PromptInputTextarea
          ref={textareaRef}
          lang={language}
          aria-label={copy.composer}
          placeholder={copy.ask}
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
            "max-md:min-h-12 pointer-coarse:min-h-12 max-md:px-4",
            compact && "md:col-start-2 md:row-start-1 md:min-h-9 md:min-w-0 md:px-4 md:py-1.5 md:placeholder:truncate",
            // Still mounted, still focused, just hidden behind the wave.
            compact && voiceActive && "md:opacity-0"
          )}
        />
        <PromptInputActions className={cn(
          COMPOSER_ACTIONS,
          "max-md:items-center max-md:px-2 max-md:pt-0 max-md:pb-2",
          compact && "md:contents"
        )}>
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
            <div className={cn(
              COMPOSER_LEFT_CONTROLS,
              "max-md:flex-nowrap",
              compact && "md:contents md:[&>*]:row-start-1"
            )}>
              <div data-composer-control="" className="col-start-1 shrink-0 max-md:[&_button]:size-11">
                <ButtonPlusMenu
                  onFilesAdded={handleFilesAdded}
                  onImageLibrary={onImageLibrary}
                  onApps={() => router.push("/apps")}
                  isAuthenticated={isUserAuthenticated}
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
              </div>
              <div data-composer-control="" className="col-start-3 min-w-0">
                <ModelSelector
                  selectedModelId={selectedModel}
                  setSelectedModelId={onSelectModel}
                  rememberedChatId={chatId}
                  pending={modelPending}
                  menuAlign={compact && isDesktop ? "end" : "start"}
                  className={cn(
                    "h-9 rounded-full transition-[background-color,color,scale] duration-(--duration-hover) active:scale-[0.97]",
                    COMPOSER_MODEL,
                    "max-md:h-11 pointer-coarse:h-11 max-md:max-w-full",
                    compact && "md:max-w-40"
                  )}
                />
              </div>
              {hasSearchSupport ? (
                <div className={cn("col-start-4 shrink-0", compact && "md:ms-1")}>
                  <ButtonSearch
                    isSelected={enableSearch}
                    onToggle={setEnableSearch}
                    isAuthenticated={isUserAuthenticated}
                  />
                </div>
              ) : null}
            </div>
          )}
          <div data-composer-control="" className={cn(
            COMPOSER_RIGHT_CONTROLS,
            "max-md:[&>button]:size-11",
            compact && "md:col-start-5 md:row-start-1 md:ps-2"
          )}>
            {value.length > 2000 && (
              <span
                aria-live="polite"
                className="text-muted-foreground/75 px-1 text-[11px] font-medium tabular-nums select-none"
                title={`${value.length.toLocaleString(language)} ${controls.characters}`}
              >
                {value.length.toLocaleString(language)}
              </span>
            )}
            <PromptInputAction
              tooltip={
                isListening
                  ? controls.done
                  : isTranscribing
                    ? controls.transcribing
                    : controls.voice
              }
            >
              <Button
                size="sm"
                variant="ghost"
                className={COMPOSER_VOICE_BUTTON}
                type="button"
                aria-label={
                  isListening ? controls.finishVoice : isTranscribing ? controls.transcribing : controls.voice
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
            {/* Before Stop, so Stop stays the last, primary control. */}
            {canQueue && onQueueMessage && (
              <PromptInputAction tooltip={`${controls.queue} (↵)`}>
                <Button
                  size="sm"
                  variant="ghost"
                  className={COMPOSER_VOICE_BUTTON}
                  type="button"
                  aria-label={controls.queue}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => onQueueMessage()}
                >
                  <ListPlus className="size-[18px]" strokeWidth={1.8} />
                </Button>
              </PromptInputAction>
            )}
            {!voiceActive && (
              <ComposerSendButton
                canSend={canSend && !isSubmitting}
                generating={isGenerating}
                sendLabel={copy.send}
                stopLabel={copy.stop}
                onSend={handleSend}
                onStop={stop}
              />
            )}
          </div>
        </PromptInputActions>
        {effectiveMascotMood && (
          <OruCompanion mood={effectiveMascotMood} />
        )}
      </PromptInput>
    </div>
  )
}
