"use client"

import { ChatInput } from "@/app/components/chat-input/chat-input"
import { ComposerDock } from "@/app/components/chat-input/composer-dock"
import { ComposerFooter } from "@/app/components/chat-input/composer-footer"
import { COMPOSER_MAX_WIDTH } from "@/app/components/chat-input/composer-styles"
import { Suggestions } from "@/app/components/chat-input/suggestions"
import { Conversation } from "@/app/components/chat/conversation"
import { useModel } from "@/app/components/chat/use-model"
import { EMPTY_PRIMARY, EmptyState } from "@/app/components/layout/empty-state"
import { useChatDraft } from "@/app/hooks/use-chat-draft"
import { ErrorNotice } from "@/components/errors/error-notice"
import {
  ScrollButton,
  type ScrollToBottomState,
} from "@/components/prompt-kit/scroll-button"
import BlurText from "@/components/ui/blur-text"
import { toNormalizedError } from "@/lib/chat-error"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { useChatSession } from "@/lib/chat-store/session/provider"
import { SYSTEM_PROMPT_DEFAULT } from "@/lib/config"
import {
  DEFAULT_GREETING,
  rememberGreeting,
  rememberTimezone,
} from "@/lib/greetings"
import { listenForSubmissions } from "@/lib/orlon-ui/actions"
import { useProjects } from "@/lib/projects/provider"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import { MessageSquareDashed, SquarePen } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { redirect, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useChatCore } from "./use-chat-core"
import { useChatOperations } from "./use-chat-operations"
import { useFileUpload } from "./use-file-upload"

const FeedbackWidget = dynamic(
  () => import("./feedback-widget").then((mod) => mod.FeedbackWidget),
  { ssr: false }
)

const DialogAuth = dynamic(
  () => import("./dialog-auth").then((mod) => mod.DialogAuth),
  { ssr: false }
)

export function Chat({
  greeting = DEFAULT_GREETING,
  greetingName,
}: {
  greeting?: string
  greetingName?: string | null
}) {
  const { chatId } = useChatSession()
  const {
    createNewChat,
    getChatById,
    updateChatModel,
    bumpChat,
    isLoading: isChatsLoading,
  } = useChats()

  const currentChat = useMemo(
    () => (chatId ? getChatById(chatId) : null),
    [chatId, getChatById]
  )

  // A chat in a project (or a new one started from a project's page, via
  // ?project=) sends the project's instructions with every message.
  const searchParams = useSearchParams()
  const { getProject } = useProjects()
  const project = getProject(
    currentChat?.project_id ?? (chatId ? null : searchParams.get("project"))
  )
  const projectBody = useMemo(
    () =>
      project
        ? { name: project.name, instructions: project.instructions }
        : null,
    [project]
  )

  const {
    messages: initialMessages,
    setMessages: setStoredMessages,
    cacheAndAddMessage,
    isLoading: messagesLoading,
  } = useMessages()
  const { user } = useUser()
  const { preferences } = useUserPreferences()
  const { draftValue, clearDraft } = useChatDraft(chatId)

  // File upload functionality
  const {
    files,
    setFiles,
    handleFileUploads,
    createOptimisticAttachments,
    cleanupOptimisticAttachments,
    handleFileUpload,
    handleFileRemove,
  } = useFileUpload()

  // Model selection
  const { selectedModel, handleModelChange } = useModel({
    currentChat: currentChat || null,
    user,
    updateChatModel,
    chatId,
  })

  // State to pass between hooks
  const [hasDialogAuth, setHasDialogAuth] = useState(false)
  // Latches once the first message is on screen, so the greeting does not
  // flash back while the placeholder is swapped for the saved message.
  const [startedHere, setStartedHere] = useState(false)
  const [scrollState, setScrollState] = useState<ScrollToBottomState | null>(
    null
  )
  const isAuthenticated = useMemo(() => !!user?.id, [user?.id])
  const systemPrompt = useMemo(
    () => user?.system_prompt || SYSTEM_PROMPT_DEFAULT,
    [user?.system_prompt]
  )

  // New state for quoted text
  const [quotedText, setQuotedText] = useState<{
    text: string
    messageId: string
  }>()
  const handleQuotedSelected = useCallback(
    (text: string, messageId: string) => {
      setQuotedText({ text, messageId })
    },
    []
  )

  // Chat operations (utils + handlers) - created first
  const finishFirstReply = useCallback(
    (id: string) => {
      if (!isAuthenticated || chatId) return
      // Let the message store commit before the address changes.
      window.setTimeout(() => {
        if (window.location.pathname === "/") {
          window.history.pushState(null, "", `/c/${id}`)
        }
      }, 0)
    },
    [chatId, isAuthenticated]
  )

  const { checkLimitsAndNotify, ensureChatExists, handleDelete } =
    useChatOperations({
      isAuthenticated,
      chatId,
      messages: initialMessages,
      selectedModel,
      systemPrompt,
      createNewChat,
      setHasDialogAuth,
      setMessages: () => {},
      setInput: () => {},
      projectId: project?.id ?? null,
    })

  // Core chat functionality (initialization + state + actions)
  const {
    messages,
    input,
    status,
    stop,
    hasSentFirstMessageRef,
    isSubmitting,
    enableSearch,
    setEnableSearch,
    submit,
    handleSuggestion,
    handleReload,
    handleInputChange,
    submitEdit,
    chatError,
    clearChatError,
  } = useChatCore({
    initialMessages,
    draftValue,
    cacheAndAddMessage,
    chatId,
    user,
    files,
    createOptimisticAttachments,
    setFiles,
    checkLimitsAndNotify,
    cleanupOptimisticAttachments,
    ensureChatExists,
    handleFileUploads,
    selectedModel,
    clearDraft,
    bumpChat,
    project: projectBody,
    onReplyFinished: finishFirstReply,
  })

  // Keep the persistent message store one frame behind the live stream. If
  // the address moves after the first reply, the chat page opens with the
  // conversation already there instead of an empty frame.
  useEffect(() => {
    if (messages.length > 0) setStoredMessages(messages)
  }, [messages, setStoredMessages])

  // Smart UI choices and follow-ups arrive here and go out as the person's
  // next message; the composer draft is left untouched.
  useEffect(() => listenForSubmissions(handleSuggestion), [handleSuggestion])

  // Same definition the composer's stop button uses, so the ring and stop agree.
  const isGenerating =
    isSubmitting || status === "submitted" || status === "streaming"

  // Memoize the chat input props
  const chatInputProps = useMemo(
    () => ({
      value: input,
      onValueChange: handleInputChange,
      onSend: submit,
      isSubmitting,
      files,
      onFileUpload: handleFileUpload,
      onFileRemove: handleFileRemove,
      onSelectModel: handleModelChange,
      selectedModel,
      isUserAuthenticated: isAuthenticated,
      stop,
      status,
      setEnableSearch,
      enableSearch,
      quotedText,
    }),
    [
      input,
      handleSuggestion,
      handleInputChange,
      submit,
      isSubmitting,
      files,
      handleFileUpload,
      handleFileRemove,
      handleModelChange,
      selectedModel,
      isAuthenticated,
      stop,
      status,
      setEnableSearch,
      enableSearch,
      quotedText,
    ]
  )

  const sending =
    isSubmitting || status === "submitted" || status === "streaming"
  // Keep the greeting and the composer where they are until the first
  // message is actually on screen. Using `isSubmitting` alone moved the
  // composer onto an empty conversation before the message landed. The
  // latch keeps it from flashing back during the placeholder swap.
  const showOnboarding =
    !chatId && messages.length === 0 && !(startedHere && sending)
  // A saved chat is already a conversation; on the home screen the footer
  // switches as soon as the first send starts.
  const conversationStarted = Boolean(chatId) || messages.length > 0 || sending
  const emptyChat =
    !!chatId && messages.length === 0 && !isSubmitting && status === "ready"
  // Still loading, or loaded but not yet handed to the conversation (one
  // render apart on reload): hold the space quietly. Loaded and truly empty:
  // nothing was saved here, so say so instead of showing a blank page.
  const hydrating = emptyChat && (messagesLoading || initialMessages.length > 0)
  const nothingSaved =
    emptyChat && !messagesLoading && initialMessages.length === 0
  const showScrollButton =
    !showOnboarding && !!scrollState && !scrollState.isAtBottom

  const retryingRef = useRef(false)
  const retryChat = useCallback(() => {
    const retry = chatError?.retry
    if (
      !retry ||
      retryingRef.current ||
      isGenerating ||
      chatError?.reconnecting
    )
      return
    retryingRef.current = true
    clearChatError()
    const work = retry === "send" ? submit() : handleReload()
    Promise.resolve(work).finally(() => {
      retryingRef.current = false
    })
  }, [chatError, clearChatError, handleReload, submit, isGenerating])

  const focusComposer = useCallback(() => {
    document
      .querySelector<HTMLTextAreaElement>(
        'textarea[placeholder="Ask anything"]'
      )
      ?.focus()
  }, [])

  const errorView = chatError ? toNormalizedError(chatError) : null
  const errorAction =
    chatError?.action === "plans" ? (
      <Link
        href="/upgrade"
        className="text-foreground focus-visible:ring-ring inline-flex h-7 items-center rounded-full px-1.5 text-xs font-medium underline underline-offset-4 transition-colors outline-none focus-visible:ring-[3px]"
      >
        See plans
      </Link>
    ) : chatError?.action === "signin" ? (
      <button
        type="button"
        onClick={() => setHasDialogAuth(true)}
        className="text-foreground focus-visible:ring-ring inline-flex h-7 items-center rounded-full px-1.5 text-xs font-medium underline underline-offset-4 transition-colors outline-none focus-visible:ring-[3px]"
      >
        Sign in
      </button>
    ) : chatError?.action === "new_chat" ? (
      <Link
        href="/"
        className="text-foreground focus-visible:ring-ring inline-flex h-7 items-center rounded-full px-1.5 text-xs font-medium underline underline-offset-4 transition-colors outline-none focus-visible:ring-[3px]"
      >
        New chat
      </Link>
    ) : chatError?.action === "edit" ? (
      <button
        type="button"
        onClick={focusComposer}
        className="text-foreground focus-visible:ring-ring inline-flex h-7 items-center rounded-full px-1.5 text-xs font-medium underline underline-offset-4 transition-colors outline-none focus-visible:ring-[3px]"
      >
        Edit message
      </button>
    ) : undefined
  const replyError = chatError?.scope === "reply" ? errorView : null
  const sendError = chatError?.scope === "send" ? errorView : null

  // Memoize the conversation props to prevent unnecessary rerenders
  const conversationProps = useMemo(
    () => ({
      messages,
      status,
      onDelete: handleDelete,
      onEdit: submitEdit,
      onReload: handleReload,
      onQuote: handleQuotedSelected,
      isUserAuthenticated: isAuthenticated,
      onScrollStateChange: setScrollState,
      error: replyError,
      errorAction: replyError ? errorAction : undefined,
      onRetryError: replyError && chatError?.retry ? retryChat : undefined,
      onDismissError: replyError ? clearChatError : undefined,
      retryingError: isGenerating || Boolean(chatError?.reconnecting),
    }),
    [
      messages,
      status,
      handleDelete,
      submitEdit,
      handleReload,
      handleQuotedSelected,
      isAuthenticated,
      replyError,
      errorAction,
      chatError?.retry,
      chatError?.reconnecting,
      retryChat,
      clearChatError,
      isGenerating,
    ]
  )

  // The timezone is needed only after the first paint. Writing it now keeps
  // the server and client render identical on this visit.
  useEffect(() => {
    rememberTimezone()
  }, [])

  // Remember the shown greeting so the next visit picks a different one.
  useEffect(() => {
    if (showOnboarding) rememberGreeting(greeting, greetingName)
  }, [showOnboarding, greeting, greetingName])

  // Once a message has been on screen, the greeting stays gone for the rest
  // of that turn. Back at an idle home screen it is a new visit again.
  useEffect(() => {
    if (messages.length > 0) setStartedHere(true)
    else if (!chatId && !sending) setStartedHere(false)
  }, [chatId, messages.length, sending])

  // Handle redirect for invalid chatId - only redirect if we're certain the chat doesn't exist
  // and we're not in a transient state during chat creation
  if (
    chatId &&
    !isChatsLoading &&
    !currentChat &&
    !isSubmitting &&
    status === "ready" &&
    messages.length === 0 &&
    !hasSentFirstMessageRef.current // Don't redirect if we've already sent a message in this session
  ) {
    return redirect("/")
  }

  // The pills leave together with the greeting, so the composer makes one
  // move instead of two.
  const hasSuggestions =
    preferences.promptSuggestions && !chatId && messages.length === 0

  return (
    <div className="@container/main relative flex h-full min-h-0 flex-col">
      <DialogAuth open={hasDialogAuth} setOpen={setHasDialogAuth} />

      <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-end md:justify-center">
        <AnimatePresence initial={false} mode="popLayout">
          {showOnboarding ? (
            <motion.div
              key="onboarding"
              className="pt-app-header flex min-h-0 w-full flex-1 items-center justify-center px-6 pb-[min(8vh,4rem)] md:flex-none md:px-0 md:pt-0 md:pb-0"
              initial={false}
              animate={{ opacity: 1 }}
            >
              <BlurText
                as="h1"
                text={greeting}
                trigger="load"
                effect="blur"
                animateBy="words"
                direction="top"
                delay={32}
                stepDuration={0.32}
                blur={8}
                distance={10}
                className="max-w-[22rem] justify-center text-center text-[22px] leading-8 font-medium tracking-tight text-balance max-md:transition-opacity max-md:duration-200 max-md:in-data-[keyboard=open]:opacity-0 max-md:in-data-[keyboard=open]:duration-0 min-[400px]:text-2xl min-[400px]:leading-9 md:mb-6 md:max-w-none md:text-2xl md:leading-8"
              />
            </motion.div>
          ) : (
            <motion.div
              key="conversation-area"
              className="flex min-h-0 w-full flex-1 flex-col"
              // The first message is already here when this appears. Fading
              // in from zero made it blink away for a frame on send.
              initial={false}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {hydrating ? (
                <div aria-busy className="w-full flex-1" />
              ) : nothingSaved ? (
                <div className="flex w-full flex-1 items-center justify-center">
                  <EmptyState
                    icon={<MessageSquareDashed strokeWidth={1.8} />}
                    title="Nothing saved in this chat"
                    description="Its messages aren't stored on this device, so there's nothing to show. You can start a new chat, or delete this one from the sidebar."
                  >
                    <Link href="/" className={EMPTY_PRIMARY}>
                      <SquarePen className="size-4" strokeWidth={1.8} />
                      New chat
                    </Link>
                  </EmptyState>
                </div>
              ) : (
                <Conversation {...conversationProps} animateIn={!sending} />
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <ComposerDock
          fade={!showOnboarding}
          composer={
            // The composer changes place when the greeting gives way to the
            // conversation. That move is instant: animating it with a layout
            // projection made the whole composer visibly stutter.
            <div className="relative z-50 w-full">
              <AnimatePresence initial={false}>
                {sendError && (
                  <motion.div
                    key={chatError?.requestId}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.18 }}
                    className="pointer-events-auto absolute inset-x-0 bottom-full z-40 mb-2 px-3"
                  >
                    <ErrorNotice
                      error={sendError}
                      onRetry={chatError?.retry ? retryChat : undefined}
                      retrying={
                        isGenerating || Boolean(chatError?.reconnecting)
                      }
                      onDismiss={clearChatError}
                      action={errorAction}
                      className={cn("mx-auto", COMPOSER_MAX_WIDTH)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
              <ScrollButton
                visible={showScrollButton}
                onClick={() => scrollState?.scrollToBottom()}
              />
              <ChatInput {...chatInputProps} />
            </div>
          }
          suggestions={
            hasSuggestions ? (
              <Suggestions
                value={input}
                onValueChange={handleInputChange}
                onSuggestion={handleSuggestion}
              />
            ) : undefined
          }
        />
      </div>

      <ComposerFooter started={conversationStarted} />
      <FeedbackWidget authUserId={user?.id} />
    </div>
  )
}
