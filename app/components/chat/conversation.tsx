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
import { cn } from "@/lib/utils"
import { Message as MessageType } from "@ai-sdk/react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { useStickToBottomContext } from "use-stick-to-bottom"
import { Message } from "./message"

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
  onQuote?: (text: string, messageId: string) => void
  isUserAuthenticated?: boolean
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
  onQuote,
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
  const last = messages[messages.length - 1]
  // A failed reply with no words is replaced by the inline error, not shown
  // beside it as an empty assistant bubble.
  const replaceLast =
    Boolean(error) &&
    last?.role === "assistant" &&
    !String(last.content ?? "").trim()
  const shown = replaceLast ? messages.slice(0, -1) : messages
  // The reply can reach "ready" a beat before its first message is in state.
  // Latch the wait from the submit until the assistant arrives, so the
  // placeholder never disappears for a frame and shrinks the conversation.
  const shownLast = shown[shown.length - 1]
  const waitingRef = useRef(false)
  if (error || shownLast?.role === "assistant") waitingRef.current = false
  else if (status === "submitted" || status === "streaming")
    waitingRef.current = true
  const waitingForReply =
    waitingRef.current && shownLast?.role === "user" && !error

  if (!messages || messages.length === 0)
    return <div className="h-full w-full"></div>

  return (
    <div className="relative flex h-full w-full flex-col items-center overflow-hidden">
      <div className="pointer-events-none absolute top-0 right-0 left-0 z-10 mx-auto flex w-full flex-col justify-center">
        <div className="h-app-header bg-background flex w-full lg:hidden lg:h-0" />
        <div className="h-app-header bg-background flex w-full mask-b-from-4% mask-b-to-100% lg:hidden" />
      </div>
      {/* A short fade on open covers the frame before a saved chat settles at
          the newest message. It is skipped for a fresh send so the composer
          never lands on an empty, still-transparent conversation. This is the
          only scroll container; the wrapper above must stay clipped so mobile
          scrolling cannot bounce between two nested scrollers. */}
      <ChatContainerRoot
        className={cn(
          "relative min-h-0 w-full flex-1",
          animateOnMount &&
            "animate-in fade-in-0 duration-200 motion-reduce:animate-none"
        )}
      >
        <KeyboardViewportPin />
        {onScrollStateChange && (
          <ScrollStateReporter onChange={onScrollStateChange} />
        )}
        <ChatContainerContent
          className="flex w-full flex-col items-center pt-20 pb-14 md:pb-16"
          style={{
            scrollbarGutter: "stable both-edges",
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
                onQuote={onQuote}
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
                "group flex w-full flex-col items-start px-3 pb-2 md:px-6",
                COMPOSER_MAX_WIDTH
              )}
              aria-live="polite"
            >
              <span className="text-muted-foreground shimmer-text orlon-reply-type">
                Thinking
              </span>
            </div>
          )}
          {error && (
            <div className={cn("w-full px-3 pb-2 md:px-6", COMPOSER_MAX_WIDTH)}>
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
