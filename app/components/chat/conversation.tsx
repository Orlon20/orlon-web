import { COMPOSER_MAX_WIDTH } from "@/app/components/chat-input/composer-styles"
import { ErrorNotice } from "@/components/errors/error-notice"
import {
  ChatContainerContent,
  ChatContainerRoot,
} from "@/components/prompt-kit/chat-container"
import {
  ScrollStateReporter,
  type ScrollToBottomState,
} from "@/components/prompt-kit/scroll-button"
import { ExtendedMessageAISDK } from "@/lib/chat-store/messages/api"
import type { NormalizedError } from "@/lib/errors"
import { initialActivityLabel } from "@/lib/orlon/chat-activity"
import { cn } from "@/lib/utils"
import { dismissKeyboard, isTouchUI } from "@/lib/viewport"
import { Message as MessageType } from "@ai-sdk/react"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { useStickToBottomContext } from "use-stick-to-bottom"
import { Message } from "./message"
import { ConversationFind } from "./conversation-find"
import { ModelStatus } from "./search-activity"
import { SelectionQuote } from "./selection-quote"
import { TurnStage } from "./turn-stage"

/**
 * Keep the newest message pinned to the bottom while the visual viewport
 * changes for the on-screen keyboard. If the person has scrolled up, their
 * place is left alone.
 */
function KeyboardViewportPin() {
  const { escapedFromLock, scrollToBottom } = useStickToBottomContext()
  const pinned = useRef(!escapedFromLock)

  useEffect(() => {
    pinned.current = !escapedFromLock
  }, [escapedFromLock])

  useEffect(() => {
    let frame = 0
    const onResize = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const vv = window.visualViewport
        if (!pinned.current || (vv && vv.scale > 1.01)) return
        void scrollToBottom("instant")
      })
    }
    const vv = window.visualViewport
    vv?.addEventListener("resize", onResize)
    window.addEventListener("resize", onResize)
    return () => {
      cancelAnimationFrame(frame)
      vv?.removeEventListener("resize", onResize)
      window.removeEventListener("resize", onResize)
    }
  }, [scrollToBottom])

  return null
}

type ConversationProps = {
  messages: MessageType[]
  status?: "streaming" | "ready" | "submitted" | "error"
  onDelete: (id: string) => void
  onEdit: (id: string, newText: string) => void
  onReload: () => void
  isUserAuthenticated?: boolean
  /** The pending turn is making a picture, not writing a reply. */
  onScrollStateChange?: (state: ScrollToBottomState | null) => void
  /** The single failed-response state, shown inside the conversation. */
  error?: NormalizedError | null
  errorAction?: ReactNode
  onRetryError?: () => void
  onDismissError?: () => void
  retryingError?: boolean
  /** Fade in when opening an existing chat, but not after a fresh send. */
  animateIn?: boolean
}

export function Conversation({
  messages,
  status = "ready",
  onDelete,
  onEdit,
  onReload,
  isUserAuthenticated,
  onScrollStateChange,
  error,
  errorAction,
  onRetryError,
  onDismissError,
  retryingError = false,
  animateIn = true,
}: ConversationProps) {
  // Captured once: removing or adding the animation class later would replay
  // it, and a fresh send must show its message immediately.
  const [animateOnMount] = useState(animateIn)
  // Remember IDs already loaded when opening an existing chat so historical
  // messages don't individually pop in while newly sent turns glide in.
  const [initialIds] = useState(
    () => new Set(animateIn ? messages.map((m) => m.id) : [])
  )
  const [loadedCount] = useState(() => (animateIn ? messages.length : 0))
  const sentCount = messages.filter((m) => m.role === "user").length
  // A turn gets its stage when it was sent here, not when an old chat opens.
  const sentHere =
    messages.findLastIndex((m) => m.role === "user") >= loadedCount
  // The jump button stays away while the view is already on its way down.
  const gliding = useRef(false)
  const scrollState = useRef<ScrollToBottomState | null>(null)
  const reportScroll = useCallback(
    (state: ScrollToBottomState | null) => {
      scrollState.current = state
      onScrollStateChange?.(
        state && gliding.current ? { ...state, isAtBottom: true } : state
      )
    },
    [onScrollStateChange]
  )
  const onGlide = useCallback(
    (next: boolean) => {
      gliding.current = next
      reportScroll(scrollState.current)
    },
    [reportScroll]
  )
  const last = messages[messages.length - 1]
  // A failed reply with no words is replaced by the inline error, not shown
  // beside it as an empty assistant bubble.
  const replaceLast =
    Boolean(error) &&
    last?.role === "assistant" &&
    !String(last.content ?? "").trim()
  const shown = replaceLast ? messages.slice(0, -1) : messages
  const waitingForReply =
    (status === "submitted" || status === "streaming") &&
    shown.at(-1)?.role === "user" &&
    !error

  if (!messages || messages.length === 0)
    return <div className="h-full w-full"></div>

  return (
    <div className="relative flex h-full w-full flex-col items-center overflow-hidden">
      <SelectionQuote />
      {/* A short fade on open covers the frame before a saved chat settles at
          the newest message. It is skipped for a fresh send so the composer
          never lands on an empty, still-transparent conversation. This is the
          only scroll container; the wrapper above must stay clipped so mobile
          scrolling cannot bounce between two nested scrollers. */}
      <ChatContainerRoot
        onClick={(event) => {
          if (!isTouchUI() || document.documentElement.dataset.keyboard !== "open") return
          const target = event.target as HTMLElement | null
          if (target?.closest("button, a, input, textarea, [role='button'], pre, code")) return
          if (window.getSelection()?.toString()) return
          dismissKeyboard()
        }}
        className={cn(
          "orlon-conversation-fade relative min-h-0 w-full flex-1 overscroll-y-contain max-md:mt-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] [&_[data-chat-message]]:scroll-mt-2 md:[&_[data-chat-message]]:scroll-mt-14 [&_[data-chat-message]:focus]:rounded-xl [&_[data-chat-message]:focus]:ring-2 [&_[data-chat-message]:focus]:ring-ring/55 [&_[data-chat-message]:focus]:ring-inset",
          animateOnMount &&
            "animate-in fade-in-0 duration-200 motion-reduce:animate-none"
        )}
      >
        <KeyboardViewportPin />
        <ConversationFind messages={shown} />
        {onScrollStateChange && (
          <ScrollStateReporter onChange={reportScroll} />
        )}
        <TurnStage turn={sentHere ? sentCount : null} onGlide={onGlide} />
        <ChatContainerContent
          className="flex w-full flex-col items-center pt-3 pb-5 md:pt-14 md:pb-8"
          style={{
            scrollbarWidth: "none",
          }}
        >
          {shown?.map((message, index) => {
            const isLast = index === shown.length - 1 && status !== "submitted"

            return (
              <Message
                key={message.id}
                id={message.id}
                variant={message.role}
                attachments={message.experimental_attachments}
                isLast={isLast}
                animateIn={!initialIds.has(message.id)}
                reply={
                  shown[index + 1]?.role === "user"
                    ? shown[index + 1].content
                    : null
                }
                onDelete={onDelete}
                onEdit={onEdit}
                onReload={onReload}
                parts={message.parts}
                annotations={message.annotations}
                status={status}
                messageGroupId={
                  (message as ExtendedMessageAISDK).message_group_id ?? null
                }
                isUserAuthenticated={isUserAuthenticated}
              >
                {message.content}
              </Message>
            )
          })}
          {waitingForReply && (
            <div
              className={cn(
                "orlon-msg-status-in group flex w-full flex-col items-start px-3 pb-2 motion-reduce:animate-none md:px-6",
                COMPOSER_MAX_WIDTH
              )}
            >
              <ModelStatus
                label={initialActivityLabel(
                  shown.at(-1)?.experimental_attachments
                )}
              />
            </div>
          )}
          {error && (
            <div
              className={cn(
                "orlon-msg-status-in w-full px-3 pb-2 motion-reduce:animate-none md:px-6",
                COMPOSER_MAX_WIDTH
              )}
            >
              <ErrorNotice
                error={error}
                onRetry={onRetryError}
                retrying={retryingError}
                onDismiss={onDismissError}
                action={errorAction}
              />
            </div>
          )}
        </ChatContainerContent>
      </ChatContainerRoot>
    </div>
  )
}
