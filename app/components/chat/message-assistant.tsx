import { ErrorNotice } from "@/components/errors/error-notice"
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
} from "@/components/prompt-kit/message"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { errorReference } from "@/lib/errors"
import { fetchClient } from "@/lib/fetch"
import { EASE_STANDARD } from "@/lib/motion"
import { SmartUiScopeProvider } from "@/lib/orlon-ui/scope"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { orlonTurnOf } from "@/lib/orlon/chat-annotations"
import { browserSpeechAvailable, speechChunks, speechText } from "@/lib/speech"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { COMPOSER_MAX_WIDTH } from "@/app/components/chat-input/composer-styles"
import type { Message as MessageAISDK } from "@ai-sdk/react"
import {
  Check,
  Copy,
  Ellipsis,
  Quote,
  RotateCcw,
  Square,
  Volume2,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { DiscoverListings, discoverListingsOf } from "./discover-listings"
import { getSources } from "./get-sources"
import { QuoteButton } from "./quote-button"
import { Reasoning } from "./reasoning"
import {
  CitationSourcesProvider,
  SearchActivity,
  SourcesRow,
} from "./search-activity"
import { SearchImages } from "./search-images"
import { SourcesList } from "./sources-list"
import { ToolInvocation } from "./tool-invocation"
import { useAssistantMessageSelection } from "./useAssistantMessageSelection"

// One shape for every response action: 32px, no border, a quiet hover wash.
const ACTION_BUTTON =
  "ease-standard text-muted-icon hover:text-foreground hover:bg-accent/60 active:bg-accent focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg bg-transparent outline-none transition-[color,background-color,scale] duration-(--duration-hover) focus-visible:ring-[3px] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 max-sm:size-9"

type MessageAssistantProps = {
  children: string
  isLast?: boolean
  reply?: string | null
  hasScrollAnchor?: boolean
  copied?: boolean
  copyToClipboard?: () => void
  onReload?: () => void
  parts?: MessageAISDK["parts"]
  annotations?: MessageAISDK["annotations"]
  status?: "streaming" | "ready" | "submitted" | "error"
  className?: string
  messageId: string
  onQuote?: (text: string, messageId: string) => void
}

export function MessageAssistant({
  children: streamedText,
  isLast,
  reply = null,
  hasScrollAnchor,
  copied,
  copyToClipboard,
  onReload,
  parts,
  annotations,
  status,
  className,
  messageId,
  onQuote,
}: MessageAssistantProps) {
  const { preferences } = useUserPreferences()
  // What Orlon's pipeline said about this reply: search steps, sources, and
  // its corrected final text when that differs from what streamed.
  const turn = useMemo(() => orlonTurnOf(annotations), [annotations])
  // When Orlon redid a thin answer, only the redo shows.
  const children =
    turn?.content ??
    (turn?.cutAt != null
      ? streamedText.slice(turn.cutAt).trimStart()
      : streamedText)
  const orlonSources = turn?.sources ?? []
  const sources = orlonSources.length
    ? (orlonSources.map((s) => ({
        ...s,
        sourceType: "url",
        id: s.url,
      })) as unknown as ReturnType<typeof getSources>)
    : getSources(parts)
  const listings = useMemo(() => discoverListingsOf(annotations), [annotations])
  const hasFollowups = /"type"\s*:\s*"followups"/.test(children)
  const listingsShown = !!listings && !(status === "streaming" && isLast)
  // Stable between renders, so the Smart UI scope below only changes when
  // something in it really does.
  const listingsNode = useMemo(
    () =>
      listingsShown && listings ? <DiscoverListings data={listings} /> : null,
    [listingsShown, listings]
  )
  const smartUiScope = useMemo(
    () => ({
      messageId,
      reply,
      live: Boolean(isLast) && status !== "streaming" && status !== "submitted",
      beforeFollowups: hasFollowups ? listingsNode : null,
    }),
    [messageId, reply, isLast, status, hasFollowups, listingsNode]
  )
  const toolInvocationParts = parts?.filter(
    (part) => part.type === "tool-invocation"
  )
  const reasoningText =
    parts
      ?.flatMap((part) => (part.type === "reasoning" ? [part.reasoning] : []))
      .join("\n\n")
      .trim() || ""
  const contentNullOrEmpty = children === null || children === ""
  const isLastStreaming = status === "streaming" && isLast
  const searchImageResults =
    parts
      ?.filter(
        (part) =>
          part.type === "tool-invocation" &&
          part.toolInvocation?.state === "result" &&
          part.toolInvocation?.toolName === "imageSearch" &&
          part.toolInvocation?.result?.content?.[0]?.type === "images"
      )
      .flatMap((part) =>
        part.type === "tool-invocation" &&
        part.toolInvocation?.state === "result" &&
        part.toolInvocation?.toolName === "imageSearch" &&
        part.toolInvocation?.result?.content?.[0]?.type === "images"
          ? (part.toolInvocation?.result?.content?.[0]?.results ?? [])
          : []
      ) ?? []

  const isQuoteEnabled = true
  const messageRef = useRef<HTMLDivElement>(null)
  const { selectionInfo, clearSelection } = useAssistantMessageSelection(
    messageRef,
    isQuoteEnabled
  )
  const handleQuoteBtnClick = useCallback(() => {
    if (selectionInfo && onQuote) {
      onQuote(selectionInfo.text, selectionInfo.messageId)
      clearSelection()
    }
  }, [selectionInfo, onQuote, clearSelection])

  // The response text as rendered, without Smart UI JSON or source cards.
  const handleQuoteAnswer = useCallback(() => {
    if (!onQuote) return
    const text =
      messageRef.current?.querySelector(".orlon-answer")?.textContent?.trim() ||
      children.trim()
    if (text) onQuote(text, messageId)
  }, [onQuote, children, messageId])

  const { account } = useOrlonAccount()
  const [isReading, setIsReading] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const speechAbortRef = useRef<AbortController | null>(null)

  const stopReading = useCallback(() => {
    speechAbortRef.current?.abort()
    speechAbortRef.current = null
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ""
      audioRef.current = null
    }
    if (browserSpeechAvailable()) window.speechSynthesis.cancel()
    setIsReading(false)
  }, [])

  useEffect(() => {
    return () => {
      speechAbortRef.current?.abort()
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ""
        audioRef.current = null
      }
      if (browserSpeechAvailable()) window.speechSynthesis.cancel()
    }
  }, [])

  const playServerAloud = useCallback(
    async (chunks: string[], signal: AbortSignal) => {
      for (const chunk of chunks) {
        if (signal.aborted) return { ok: true as const }
        let reply: Response
        try {
          reply = await fetchClient("/api/orlon/voice/speak", {
            method: "POST",
            body: JSON.stringify({ text: chunk }),
            signal,
          })
        } catch {
          return { ok: false as const, status: 0, message: "" }
        }
        if (!reply.ok) {
          let message = ""
          try {
            const data = await reply.json()
            message =
              typeof data?.error === "string"
                ? data.error
                : typeof data?.error?.message === "string"
                  ? data.error.message
                  : ""
          } catch {
            // The status code still decides whether browser speech can take over.
          }
          return { ok: false as const, status: reply.status, message }
        }
        const url = URL.createObjectURL(await reply.blob())
        try {
          await new Promise<void>((resolve, reject) => {
            const audio = new Audio(url)
            audioRef.current = audio
            const finish = () => {
              if (audioRef.current === audio) audioRef.current = null
              resolve()
            }
            audio.onended = finish
            audio.onerror = () => reject(new Error("audio playback failed"))
            signal.addEventListener(
              "abort",
              () => {
                audio.pause()
                finish()
              },
              { once: true }
            )
            void audio.play().catch(reject)
          })
        } catch {
          return { ok: false as const, status: 0, message: "" }
        } finally {
          URL.revokeObjectURL(url)
        }
      }
      return { ok: true as const }
    },
    []
  )

  const playBrowserAloud = useCallback(
    (chunks: string[], signal: AbortSignal) =>
      new Promise<void>((resolve) => {
        if (!browserSpeechAvailable()) {
          resolve()
          return
        }
        const synth = window.speechSynthesis
        synth.cancel()
        const voices = synth.getVoices()
        const voice =
          voices.find((v) => v.lang.toLowerCase().startsWith("en")) ?? voices[0]
        let index = 0
        const next = () => {
          if (signal.aborted || index >= chunks.length) {
            resolve()
            return
          }
          const utterance = new SpeechSynthesisUtterance(chunks[index++])
          utterance.lang = document.documentElement.lang || "en"
          if (voice) utterance.voice = voice
          utterance.onend = next
          utterance.onerror = (event) => {
            if (event.error === "canceled" || event.error === "interrupted") {
              resolve()
            } else {
              next()
            }
          }
          // Chrome can ignore speak() in the same tick as cancel().
          window.setTimeout(() => {
            if (!signal.aborted) synth.speak(utterance)
            else resolve()
          }, 0)
        }
        window.setTimeout(next, 0)
      }),
    []
  )

  const handleReadAloud = useCallback(() => {
    if (isReading) {
      stopReading()
      return
    }
    const text = speechText(children)
    if (!text) {
      toast({ title: "There isn't anything to read yet.", status: "error" })
      return
    }
    const chunks = speechChunks(text)
    if (!chunks.length) return

    const controller = new AbortController()
    speechAbortRef.current = controller
    setIsReading(true)
    void (async () => {
      try {
        // A signed-in account gets Orlon's voices, which also works in a
        // webview with no installed speech engine. Guests keep the browser's.
        if (account.state === "signedIn") {
          const server = await playServerAloud(chunks, controller.signal)
          if (server.ok || controller.signal.aborted) return
          // Limits and sign-out fall through to the local engine; a real
          // playback failure has already surfaced through the catch below.
          if (
            server.status !== 401 &&
            server.status !== 403 &&
            server.status !== 429 &&
            server.status !== 0
          ) {
            toast({
              title: server.message || "Couldn't play this response aloud.",
              status: "error",
            })
            return
          }
        }
        if (!browserSpeechAvailable()) {
          toast({
            title: "Read aloud isn't available here.",
            status: "error",
          })
          return
        }
        await playBrowserAloud(chunks, controller.signal)
      } catch {
        if (!controller.signal.aborted) {
          toast({
            title: "Couldn't play this response aloud.",
            status: "error",
          })
        }
      } finally {
        if (speechAbortRef.current === controller) {
          speechAbortRef.current = null
          setIsReading(false)
        }
      }
    })()
  }, [
    account.state,
    children,
    isReading,
    playBrowserAloud,
    playServerAloud,
    stopReading,
  ])

  return (
    <Message
      className={cn(
        "group flex w-full flex-1 items-start gap-4 px-3 pb-1.5 md:px-6 md:pb-2",
        COMPOSER_MAX_WIDTH,
        hasScrollAnchor && "min-h-scroll-anchor",
        className
      )}
    >
      <div
        ref={messageRef}
        className={cn(
          "relative flex min-w-full flex-col gap-1.5",
          isLast && "pb-6 md:pb-8"
        )}
        {...(isQuoteEnabled && { "data-message-id": messageId })}
      >
        {reasoningText && (
          <Reasoning
            reasoning={reasoningText}
            // Reasoning is only "active" until the answer text starts.
            isStreaming={isLastStreaming && contentNullOrEmpty}
          />
        )}

        {toolInvocationParts &&
          toolInvocationParts.length > 0 &&
          preferences.showToolInvocations && (
            <ToolInvocation toolInvocations={toolInvocationParts} />
          )}

        {searchImageResults.length > 0 && (
          <SearchImages results={searchImageResults} />
        )}

        {turn && (
          <SearchActivity
            turn={turn}
            live={
              isLast === true &&
              (status === "streaming" || status === "submitted")
            }
            waiting={contentNullOrEmpty}
          />
        )}

        {contentNullOrEmpty &&
          !(isLast && (status === "streaming" || status === "submitted")) &&
          !reasoningText &&
          !(toolInvocationParts && toolInvocationParts.length > 0) &&
          searchImageResults.length === 0 && (
            <ErrorNotice
              error={{
                requestId: messageId,
                category: "empty",
                title: "The model didn't return a response",
                message:
                  "Try again. If it keeps happening, choose another model.",
                reference: errorReference(messageId),
                retryAfterMs: 0,
                retry: true,
              }}
              onRetry={isLast && onReload ? onReload : undefined}
            />
          )}

        {contentNullOrEmpty ? null : (
          <CitationSourcesProvider value={orlonSources}>
            <SmartUiScopeProvider value={smartUiScope}>
              <MessageContent
                className={cn(
                  "prose dark:prose-invert orlon-answer relative min-w-full bg-transparent p-0"
                )}
                markdown={true}
                sources={sources}
                streaming={isLastStreaming}
              >
                {children}
              </MessageContent>
            </SmartUiScopeProvider>
          </CitationSourcesProvider>
        )}

        {/* Listings arrive with the reply but show once it has finished,
            so the answer reads first and the cards settle in under it.
            When the reply ends with follow-ups, they sit above those. */}
        {listingsNode && !hasFollowups && listingsNode}

        {orlonSources.length > 0
          ? // Sources are reference material for a finished answer. Showing
            // them while "Writing the answer" competes with the reply.
            !isLastStreaming && <SourcesRow sources={orlonSources} />
          : sources && sources.length > 0 && <SourcesList sources={sources} />}

        {Boolean(contentNullOrEmpty) ? null : (
          <MessageActions
            role="group"
            aria-label="Response actions"
            className="-ml-1.5 flex items-center gap-0.5"
          >
            <MessageAction tooltip={copied ? "Copied" : "Copy"} side="bottom">
              <button
                className={ACTION_BUTTON}
                aria-label={copied ? "Copied" : "Copy text"}
                onClick={copyToClipboard}
                type="button"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {copied ? (
                    <motion.span
                      key="copied"
                      initial={{ opacity: 0, scale: 0.6, rotate: -20 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ duration: 0.15, ease: EASE_STANDARD }}
                      className="grid place-items-center"
                    >
                      <Check className="size-4" strokeWidth={1.7} />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="copy"
                      initial={{ opacity: 0, scale: 0.7 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.7 }}
                      transition={{ duration: 0.12, ease: EASE_STANDARD }}
                      className="grid place-items-center"
                    >
                      <Copy className="size-4" strokeWidth={1.7} />
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            </MessageAction>

            <MessageAction
              tooltip={isReading ? "Stop reading" : "Read aloud"}
              side="bottom"
            >
              <button
                className={ACTION_BUTTON}
                aria-label={isReading ? "Stop reading" : "Read aloud"}
                aria-pressed={isReading}
                onClick={handleReadAloud}
                type="button"
              >
                {isReading ? (
                  <Square
                    className="size-4"
                    strokeWidth={1.7}
                    fill="currentColor"
                  />
                ) : (
                  <Volume2 className="size-4" strokeWidth={1.7} />
                )}
              </button>
            </MessageAction>

            {isLast ? (
              <MessageAction tooltip="Regenerate" side="bottom">
                <button
                  className={ACTION_BUTTON}
                  aria-label="Regenerate"
                  onClick={onReload}
                  disabled={status === "streaming" || status === "submitted"}
                  type="button"
                >
                  <RotateCcw className="size-4" strokeWidth={1.7} />
                </button>
              </MessageAction>
            ) : null}

            {onQuote ? (
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        className={ACTION_BUTTON}
                        aria-label="More actions"
                        type="button"
                      >
                        <Ellipsis className="size-4" strokeWidth={1.7} />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">More actions</TooltipContent>
                </Tooltip>
                <DropdownMenuContent
                  align="start"
                  side="bottom"
                  sideOffset={6}
                  className="min-w-44"
                >
                  <DropdownMenuItem onSelect={handleQuoteAnswer}>
                    <Quote className="size-4" strokeWidth={1.7} />
                    Quote in reply
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </MessageActions>
        )}

        {isQuoteEnabled && selectionInfo && selectionInfo.messageId && (
          <QuoteButton
            mousePosition={selectionInfo.position}
            onQuote={handleQuoteBtnClick}
            messageContainerRef={messageRef}
            onDismiss={clearSelection}
          />
        )}
      </div>
    </Message>
  )
}
