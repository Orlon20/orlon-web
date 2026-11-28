"use client"

import { ComposerSendButton } from "@/app/components/chat-input/composer-send-button"
import {
  COMPOSER_ACTIONS,
  COMPOSER_SURFACE,
  COMPOSER_TEXTAREA,
  COMPOSER_VOICE_BUTTON,
} from "@/app/components/chat-input/composer-styles"
import { COMPOSER_CONTROL } from "@/app/components/chat-input/control-styles"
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
import { fetchClient } from "@/lib/fetch"
import { useModel } from "@/lib/model-store/provider"
import { getModelInfo } from "@/lib/models"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  ORLON_ATTACHMENT_LIMIT,
  ORLON_FILE_ACCEPT,
  ORLON_IMAGE_ACCEPT,
  validateOrlonFiles,
} from "@/lib/orlon/attachments"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { dismissKeyboardWithin, isTouchUI } from "@/lib/viewport"
import { Loader2, Mic } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ButtonPlusMenu } from "./button-plus-menu"
import { ButtonSearch } from "./button-search"
import { clipboardImages, preparePastedImages } from "./clipboard-images"
import { FileList } from "./file-list"
import { useDictation } from "./use-dictation"
import { VoiceWave } from "./voice-wave"

type ChatInputProps = {
  value: string
  onValueChange: (value: string) => void
  onSend: () => Promise<boolean>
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
  quotedText?: { text: string; messageId: string } | null
}

export function ChatInput({
  value,
  onValueChange,
  onSend,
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
  quotedText,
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
                'textarea[placeholder="Ask anything"]'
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

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (isGenerating || isSubmitting) {
        e.preventDefault()
        return
      }

      if (e.key === "Enter" && !e.shiftKey) {
        if (!canSend) {
          return
        }

        e.preventDefault()
        handleSend()
      }
    },
    [canSend, handleSend, isGenerating, isSubmitting]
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
      const images = clipboardImages(event.clipboardData)
      if (images.length === 0) return

      const canAttachImages = isUserAuthenticated || !isSupabaseEnabled
      if (!canAttachImages) {
        event.preventDefault()
        return
      }

      // Keep the browser from also pasting the image as text/HTML.
      event.preventDefault()
      handleFilesAdded(preparePastedImages(images))
    },
    [handleFilesAdded, isUserAuthenticated]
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

  useEffect(() => {
    if (quotedText) {
      const quoted = quotedText.text
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n")
      onValueChange(value ? `${value}\n\n${quoted}\n\n` : `${quoted}\n\n`)

      if (canFocusUnprompted()) {
        requestAnimationFrame(() => {
          textareaRef.current?.focus()
        })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotedText, onValueChange])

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
        textareaRef.current?.focus()
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <PromptInput
        className={cn(COMPOSER_SURFACE, isDragging && "ring-ring/40 ring-1")}
        maxHeight="min(200px, 28dvh)"
        value={value}
        onValueChange={onValueChange}
      >
        <FileList files={files} onFileRemove={onFileRemove} />
        <PromptInputTextarea
          ref={textareaRef}
          placeholder="Ask anything"
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          className={COMPOSER_TEXTAREA}
        />
        <PromptInputActions className={COMPOSER_ACTIONS}>
          {voiceActive ? (
            <VoiceWave
              analyser={dictation.analyser}
              startedAt={dictation.startedAt}
              transcribing={isTranscribing}
              onCancel={dictation.cancel}
            />
          ) : (
            <div className="flex items-center gap-1.5">
              <ButtonPlusMenu
                onFilesAdded={handleFilesAdded}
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
                className={cn(COMPOSER_CONTROL, "gap-1.5 px-3 md:h-9")}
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
          <div className="flex shrink-0 items-center gap-1.5">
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
            <ComposerSendButton
              canSend={canSend && !isSubmitting}
              generating={isGenerating}
              sendLabel="Send message"
              stopLabel="Stop generating"
              onSend={handleSend}
              onStop={stop}
            />
          </div>
        </PromptInputActions>
      </PromptInput>
    </div>
  )
}
