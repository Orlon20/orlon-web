import { useSteadyText } from "@/app/hooks/use-steady-text"
import { COMPOSER_MAX_WIDTH } from "@/app/components/chat-input/composer-styles"
import { ErrorNotice } from "@/components/errors/error-notice"
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
} from "@/components/prompt-kit/message"
import { toast } from "@/components/ui/toast"
import { errorReference } from "@/lib/errors"
import { chatModel3dOf } from "@/lib/create3d/chat"
import { chatImageOf } from "@/lib/create-image/chat"
import { fetchClient } from "@/lib/fetch"
import { EASE_STANDARD } from "@/lib/motion"
import { SmartUiScopeProvider } from "@/lib/orlon-ui/scope"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { displayAssistantText, orlonTurnOf } from "@/lib/orlon/chat-annotations"
import { AnswerRating, taskKindOf } from "./answer-rating"
import { browserSpeechAvailable, speechChunks, speechText } from "@/lib/speech"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import type { Message as MessageAISDK } from "@ai-sdk/react"
import type { ToolInvocationUIPart } from "@ai-sdk/ui-utils"
import {
  Check,
  Copy,
  RotateCcw,
  Square,
  Volume2,
} from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { GeneratedImage } from "./generated-image"

const LazyInlineModel3D = dynamic(
  () => import("./inline-model3d").then((m) => m.InlineModel3D),
  { ssr: false }
)
import { getSources } from "./get-sources"
import {
  CitationSourcesProvider,
  SearchActivity,
  SourcesRow,
} from "./search-activity"
import { MESSAGE_ACTION_BUTTON } from "./action-styles"
import { SearchImages } from "./search-images"
import { SourcesList } from "./sources-list"
import { ToolInvocation, toolInvocationHasConnectLink } from "./tool-invocation"

const ACTION_BUTTON = MESSAGE_ACTION_BUTTON

type MessageAssistantProps = {
  children: string
  isLast?: boolean
  animateIn?: boolean
  reply?: string | null
  copied?: boolean
  copyToClipboard?: () => void
  onReload?: () => void
  parts?: MessageAISDK["parts"]
  annotations?: MessageAISDK["annotations"]
  status?: "streaming" | "ready" | "submitted" | "error"
  className?: string
  messageId: string
}

export function MessageAssistant({
  children: streamedText,
  isLast,
  animateIn = true,
  reply = null,
  copied,
  copyToClipboard,
  onReload,
  parts,
  annotations,
  status,
  className,
  messageId,
}: MessageAssistantProps) {
  const { shared, language } = useChatLanguage()
  const { preferences } = useUserPreferences()
  const reduceMotion = useReducedMotion()
  const image = useMemo(() => chatImageOf(annotations), [annotations])
  const model3d = useMemo(() => chatModel3dOf(annotations), [annotations])
  // What Orlon's pipeline said about this reply: search steps, sources, and
  // its corrected final text when that differs from what streamed.
  const turn = useMemo(() => orlonTurnOf(annotations), [annotations])
  // When Orlon redid a thin answer, only the redo shows.
  // When Orlon redid a thin answer, only the redo shows.
  const children = useMemo(
    () => displayAssistantText(streamedText, annotations),
    [annotations, streamedText]
  )
  const orlonSources = turn?.sources ?? []
  const sources = orlonSources.length
    ? (orlonSources.map((s) => ({
        ...s,
        sourceType: "url",
        id: s.url,
      })) as unknown as ReturnType<typeof getSources>)
    : getSources(parts)
  const smartUiScope = useMemo(
    () => ({
      messageId,
      reply,
      live: Boolean(isLast) && status !== "streaming" && status !== "submitted",
      beforeFollowups: null,
    }),
    [messageId, reply, isLast, status]
  )
  const toolInvocationParts = parts?.filter(
    (part): part is ToolInvocationUIPart =>
      part.type === "tool-invocation" &&
      part.toolInvocation?.toolName !== "imageSearch"
  )
  const shouldRenderToolInvocations = Boolean(
    toolInvocationParts &&
      toolInvocationParts.length > 0 &&
      toolInvocationParts.some(toolInvocationHasConnectLink)
  )
  const contentNullOrEmpty = children === null || children === ""
  const { shown, writing } = useSteadyText(
    children ?? "",
    status === "streaming" && Boolean(isLast)
  )
  // Until the last word is on screen, the reply is still being written.
  const isLastStreaming = writing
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

  const messageRef = useRef<HTMLDivElement>(null)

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
      data-chat-message={messageId}
      tabIndex={-1}
      className={cn(
        "group flex w-full items-start gap-4 px-4 pb-4 md:px-6",
        COMPOSER_MAX_WIDTH,
        className
      )}
    >
      <div
        ref={messageRef}
        className={cn(
          "relative flex min-w-full flex-col gap-1.5 motion-reduce:animate-none",
          animateIn && "orlon-msg-assistant-in"
        )}
      >
        <SearchActivity
          turn={turn}
          live={Boolean(isLast && (status === "streaming" || status === "submitted"))}
          waiting={contentNullOrEmpty && !image && !model3d}
          showHistory={preferences.showToolInvocations}
        />

        {searchImageResults.length > 0 && (
          <SearchImages results={searchImageResults} />
        )}

        {shouldRenderToolInvocations && toolInvocationParts && (
          <ToolInvocation toolInvocations={toolInvocationParts} />
        )}

        {contentNullOrEmpty &&
          !image &&
          !model3d &&
          !(isLast && (status === "streaming" || status === "submitted")) &&
          !(toolInvocationParts && toolInvocationParts.length > 0) &&
          searchImageResults.length === 0 &&
          (turn?.stopped ? (
            <div
              role="status"
              className="text-muted-foreground flex items-center gap-2.5 py-0.5 text-[13.5px]"
            >
              <span lang={language}>{shared.stopped}</span>
              {isLast && onReload && (
                <button
                  type="button"
                  onClick={onReload}
                  className="text-foreground/85 hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-1 rounded-full px-3 py-2 text-xs font-medium underline underline-offset-4 transition-colors outline-none focus-visible:ring-[3px]"
                >
                  <RotateCcw className="size-3" strokeWidth={1.8} />
                  <span lang={language}>{shared.retry}</span>
                </button>
              )}
            </div>
          ) : (
            <ErrorNotice
              error={{
                requestId: messageId,
                category: "empty",
                title: "No answer came back",
                message:
                  "This model stopped before writing anything. Try again, or pick another model for this question.",
                reference: errorReference(messageId),
                retryAfterMs: 0,
                retry: true,
              }}
              onRetry={isLast && onReload ? onReload : undefined}
            />
          ))}

        {image ? (
          <GeneratedImage
            key={image.id ?? image.src}
            image={image}
            onRedo={isLast && onReload ? onReload : undefined}
            redoDisabled={status === "streaming" || status === "submitted"}
          />
        ) : contentNullOrEmpty ? null : (
          <CitationSourcesProvider value={orlonSources}>
            <SmartUiScopeProvider value={smartUiScope}>
              <MessageContent
                className={cn(
                  "prose dark:prose-invert orlon-answer orlon-reply-type relative min-w-full bg-transparent p-0"
                )}
                markdown={true}
                sources={sources}
                streaming={isLastStreaming}
              >
                {shown}
              </MessageContent>
            </SmartUiScopeProvider>
          </CitationSourcesProvider>
        )}

        {model3d && !image && <LazyInlineModel3D model={model3d} />}

        {turn?.noSearch && !isLastStreaming && !image && (
          <p className="text-muted-foreground text-xs">
            This model can&apos;t search the web, so this answer comes from its
            training data and may be out of date.
          </p>
        )}

        {turn?.truncated && !isLastStreaming && !image && !turn?.stopped && (
          <p className="text-muted-foreground text-xs">
            This answer reached the model&apos;s length limit and stopped
            there. Ask it to continue if you need the rest.
          </p>
        )}

        {turn?.stopped && !contentNullOrEmpty && !isLastStreaming && !image && (
          <p className="text-muted-foreground text-xs">
            You stopped this response.
          </p>
        )}

        {orlonSources.length > 0
          ? // Sources are reference material for a finished answer. Showing
            // them while "Writing the answer" competes with the reply.
            !isLastStreaming && <SourcesRow sources={orlonSources} />
          : sources && sources.length > 0 && <SourcesList sources={sources} />}

        {!image && contentNullOrEmpty ? null : (
          <MessageActions
            role="group"
            lang={language}
            aria-label={shared.actions}
            // Hidden while the reply is still being written, but kept in the
            // layout: showing the row mid-stream made it ride down the screen
            // with every line, and adding it at the end made the reply jump.
            aria-hidden={isLastStreaming || undefined}
            inert={isLastStreaming || undefined}
            className={cn(
              "orlon-reply-actions -ml-1.5 flex items-center gap-0.5 transition-opacity duration-(--duration-dialog)",
              isLastStreaming && "invisible opacity-0 duration-0",
              // Like ChatGPT: the latest answer keeps its actions in view; earlier
              // ones show them on hover or keyboard focus, so a long chat isn't
              // a column of repeated icons. Touch screens always show them.
              !isLast &&
                "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-within:opacity-100"
            )}
          >
            {!image && (
              <MessageAction tooltip={copied ? shared.copied : shared.copy} side="bottom">
                <button
                  className={ACTION_BUTTON}
                  aria-label={copied ? shared.copied : shared.copy}
                  onClick={copyToClipboard}
                  type="button"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {copied ? (
                      <motion.span
                        key="copied"
                        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.6, rotate: -20 }}
                        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, rotate: 0 }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
                        transition={{ duration: reduceMotion ? 0.01 : 0.15, ease: EASE_STANDARD }}
                        className="grid place-items-center"
                      >
                        <Check className="size-4" strokeWidth={1.8} />
                      </motion.span>
                    ) : (
                      <motion.span
                        key="copy"
                        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                        transition={{ duration: reduceMotion ? 0.01 : 0.12, ease: EASE_STANDARD }}
                        className="grid place-items-center"
                      >
                        <Copy className="size-4" strokeWidth={1.8} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              </MessageAction>
            )}

            <AnswerRating
              model={turn?.model ?? null}
              task={taskKindOf(turn, children)}
            />

            {!image && (
              <MessageAction
                tooltip={isReading ? shared.stopReading : shared.read}
                side="bottom"
              >
                <button
                  className={ACTION_BUTTON}
                  aria-label={isReading ? shared.stopReading : shared.read}
                  aria-pressed={isReading}
                  onClick={handleReadAloud}
                  type="button"
                >
                  {isReading ? (
                    <Square
                      className="size-4"
                      strokeWidth={1.8}
                      fill="currentColor"
                    />
                  ) : (
                    <Volume2 className="size-4" strokeWidth={1.8} />
                  )}
                </button>
              </MessageAction>
            )}

            {isLast && !image ? (
              <MessageAction tooltip={shared.regenerate} side="bottom">
                <button
                  className={ACTION_BUTTON}
                  aria-label={shared.regenerate}
                  onClick={onReload}
                  disabled={status === "streaming" || status === "submitted"}
                  type="button"
                >
                  <RotateCcw className="size-4" strokeWidth={1.8} />
                </button>
              </MessageAction>
            ) : null}
          </MessageActions>
        )}
      </div>
    </Message>
  )
}
