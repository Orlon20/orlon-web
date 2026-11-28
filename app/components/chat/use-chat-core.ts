import { syncRecentMessages } from "@/app/components/chat/syncRecentMessages"
import { useChatDraft } from "@/app/hooks/use-chat-draft"
import { toast } from "@/components/ui/toast"
import { getOrCreateGuestUserId } from "@/lib/api"
import {
  canAutoRetry,
  clientIdOf,
  describeChatError,
  newErrorReference,
  type ChatError,
} from "@/lib/chat-error"
import { linkConversation } from "@/lib/chat-store/chats/links"
import { useChats } from "@/lib/chat-store/chats/provider"
import { cacheMessages } from "@/lib/chat-store/messages/api"
import { MESSAGE_MAX_LENGTH, SYSTEM_PROMPT_DEFAULT } from "@/lib/config"
import { Attachment } from "@/lib/file-handling"
import { useModel } from "@/lib/model-store/provider"
import { conversationOf } from "@/lib/orlon/chat-annotations"
import { useTermsAcceptance } from "@/lib/orlon/terms-provider"
import { API_ROUTE_CHAT } from "@/lib/routes"
import { supportsThinkingEffort } from "@/lib/thinking-effort/config"
import { getThinkingEffort } from "@/lib/thinking-effort/store"
import type { UserProfile } from "@/lib/user/types"
import { generateUUID } from "@/lib/utils"
import type { Message } from "@ai-sdk/react"
import { useChat } from "@ai-sdk/react"
import { useSearchParams } from "next/navigation"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

export type SearchDepth = "auto" | "quick" | "research" | "deep"

const CLIENT_TIME_ZONE =
  typeof Intl !== "undefined"
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : undefined

type UseChatCoreProps = {
  initialMessages: Message[]
  draftValue: string
  cacheAndAddMessage: (message: Message) => void
  chatId: string | null
  user: UserProfile | null
  files: File[]
  createOptimisticAttachments: (
    files: File[]
  ) => Array<{ name: string; contentType: string; url: string }>
  setFiles: (files: File[]) => void
  checkLimitsAndNotify: (uid: string) => Promise<boolean>
  cleanupOptimisticAttachments: (attachments?: Array<{ url?: string }>) => void
  ensureChatExists: (uid: string, input: string) => Promise<string | null>
  handleFileUploads: (
    uid: string,
    chatId: string
  ) => Promise<Attachment[] | null>
  selectedModel: string
  clearDraft: () => void
  bumpChat: (chatId: string) => void
  /** The chat's project; its instructions go with every message. */
  project?: { name: string; instructions: string } | null
  /** Called once the first reply is saved, so the address can move then. */
  onReplyFinished?: (chatId: string) => void
}

/** A dead connection has no error event: notice when the stream goes quiet.
 * These are deliberately longer than the server's own model-stall limits so
 * the server gets the first chance to recover. */
const STREAM_FIRST_EVENT_MS = 180_000
const STREAM_BETWEEN_EVENTS_MS = 120_000
const STREAM_WATCH_MS = 5_000

export function useChatCore({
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
  project,
  onReplyFinished,
}: UseChatCoreProps) {
  // State management
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [hasDialogAuth, setHasDialogAuth] = useState(false)
  const [enableSearch, setEnableSearch] = useState(false)
  // How hard Orlon searches: "auto" lets it decide. Deep Research is a
  // one-off choice and goes back to auto once that answer is in.
  const [searchDepth, setSearchDepth] = useState<SearchDepth>("auto")
  // Shown in the conversation, with a retry where one makes sense. A toast
  // alone left failures visible only in the console.
  const [chatError, setChatError] = useState<ChatError | null>(null)
  // The reply's own retry, set once useChat exists (used from the error toast).
  const retryWithRef = useRef<(depth: SearchDepth) => void>(() => {})
  const reloadRef = useRef<() => void>(() => {})
  // The current messages, read by the error path without depending on a
  // render that may not have committed yet.
  const messagesRef = useRef<Message[]>([])
  // One automatic reconnect per sent message, never a loop.
  const autoRetriedRef = useRef(false)
  const lastStreamActivityRef = useRef(Date.now())
  const autoRetryTimerRef = useRef<number | null>(null)

  const { models } = useModel()
  const { acceptTerms } = useTermsAcceptance()
  // Only send the chosen level when the selected model can use it.
  const thinkingEffortSupported = supportsThinkingEffort(
    models.find((model) => model.id === selectedModel)
  )

  // Refs and derived state
  const hasSentFirstMessageRef = useRef(false)
  const reloadingRef = useRef(false)
  const abortSubmitRef = useRef(false)
  const prevChatIdRef = useRef<string | null>(chatId)
  const routeChatIdRef = useRef<string | null>(chatId)
  // The chat this conversation belongs to, known from the moment a message
  // is sent (before the address changes to /c/<id>).
  const activeChatIdRef = useRef<string | null>(chatId)
  if (chatId) activeChatIdRef.current = chatId
  const isAuthenticated = useMemo(() => !!user?.id, [user?.id])
  const systemPrompt = useMemo(
    () => user?.system_prompt || SYSTEM_PROMPT_DEFAULT,
    [user?.system_prompt]
  )

  // Search params handling
  const searchParams = useSearchParams()
  const prompt = searchParams.get("prompt")

  // Chats operations
  const { updateTitle } = useChats()

  const clearAutoRetry = useCallback(() => {
    if (autoRetryTimerRef.current !== null) {
      window.clearTimeout(autoRetryTimerRef.current)
      autoRetryTimerRef.current = null
    }
  }, [])

  const clearChatError = useCallback(() => {
    clearAutoRetry()
    setChatError(null)
  }, [clearAutoRetry])

  /** Keep the first error for a request; never stack duplicates. */
  const applyError = useCallback((next: ChatError) => {
    setChatError((current) => {
      if (!current || current.requestId !== next.requestId) return next
      if (current.reconnecting) return next
      return current
    })
  }, [])

  // Handle errors directly in onError callback
  const handleError = useCallback(
    (error: Error) => {
      let errorMsg = error.message || "Something went wrong."
      let errorCode = ""
      let errorStatus = 0
      let retryAfterMs = 0

      try {
        const parsed = JSON.parse(errorMsg)
        const nested = parsed?.error
        errorCode = String(parsed?.code ?? nested?.code ?? "")
        errorStatus = Number(
          parsed?.status ?? parsed?.statusCode ?? nested?.status ?? 0
        )
        const retry =
          parsed?.retryAfterMs ??
          parsed?.retryAfter ??
          parsed?.retry_after ??
          nested?.retryAfterMs ??
          nested?.retryAfter ??
          nested?.retry_after
        if (typeof retry === "number" && Number.isFinite(retry)) {
          retryAfterMs = retry < 1000 ? retry * 1000 : retry
        }

        if (typeof nested === "string" && nested) {
          errorMsg = nested
        } else if (typeof nested?.message === "string" && nested.message) {
          errorMsg = nested.message
        } else if (typeof parsed?.message === "string" && parsed.message) {
          errorMsg = parsed.message
        }
      } catch {
        // Keep the original message when it is not JSON.
      }

      // Orlon suggests Deep Research for this question: ask, never start it unasked.
      if (errorCode === "deep_research_confirmation") {
        toast({
          title: errorMsg,
          status: "info",
          button: {
            label: "Run Deep Research",
            onClick: () => retryWithRef.current("deep"),
          },
        })
        return
      }

      // The user message id is the request id: every error from this one
      // request maps to the same card.
      const lastUser = [...messagesRef.current]
        .reverse()
        .find((message) => message.role === "user")
      const retryKey = clientIdOf(lastUser?.id)
      const requestId = retryKey || newErrorReference()
      const described = describeChatError({
        phase: "reply",
        raw: errorMsg,
        code: errorCode,
        status: errorStatus,
        requestId,
        retryAfterMs,
      })

      if (
        canAutoRetry(described) &&
        retryKey &&
        !autoRetriedRef.current &&
        (typeof navigator === "undefined" || navigator.onLine !== false)
      ) {
        autoRetriedRef.current = true
        clearAutoRetry()
        setChatError({
          ...described,
          title: "Reconnecting…",
          message:
            "The connection dropped before the answer started. Trying once more.",
          retry: null,
          reconnecting: true,
        })
        autoRetryTimerRef.current = window.setTimeout(() => {
          autoRetryTimerRef.current = null
          const last = messagesRef.current[messagesRef.current.length - 1]
          const partial =
            last?.role === "assistant" &&
            String(last.content ?? "").trim().length > 0
          if (partial) {
            setChatError(described)
            return
          }
          reloadRef.current()
        }, 350)
        return
      }

      applyError(described)
    },
    [applyError, clearAutoRetry]
  )

  // Initialize useChat
  const {
    messages,
    input,
    handleSubmit,
    status,
    error,
    reload,
    stop,
    setMessages,
    setInput,
    append,
  } = useChat({
    api: API_ROUTE_CHAT,
    // Merged into every request, so "today" means the person's today.
    // The project rides along too, so its instructions apply to every turn.
    body: {
      timeZone: CLIENT_TIME_ZONE,
      ...(project && { project }),
      ...(searchDepth !== "auto" && {
        searchDepth,
        // Picking Deep Research in the menu is the person's confirmation.
        deepConfirmed: searchDepth === "deep",
      }),
    },
    // Every message gets its own id, even when replies arrive back to back.
    generateId: generateUUID,
    // Batch token state updates to one frame so long replies do not force a
    // React commit per provider chunk. The first token still appears within
    // a frame of arriving.
    experimental_throttle: 32,
    initialMessages,
    initialInput: draftValue,
    onFinish: async (m) => {
      cacheAndAddMessage(m)
      setSearchDepth((d) => (d === "deep" ? "auto" : d))
      try {
        const effectiveChatId =
          chatId ||
          prevChatIdRef.current ||
          (typeof window !== "undefined"
            ? localStorage.getItem("guestChatId")
            : null)

        if (!effectiveChatId) return
        // The first reply is complete and stored. Only now move the address
        // to /c/<id>: doing it at send time remounted the chat and the stream.
        if (!chatId) onReplyFinished?.(effectiveChatId)
        const conversationId = conversationOf([m])
        if (conversationId) {
          await linkConversation(effectiveChatId, conversationId).catch(
            () => undefined
          )
        }
        await syncRecentMessages(effectiveChatId, setMessages, 2)
      } catch (error) {
        console.error("Message ID reconciliation failed: ", error)
      }
    },
    onError: handleError,
  })

  const stopGeneration = useCallback(() => {
    abortSubmitRef.current = true
    stop()
  }, [stop])

  // Handle search params on mount
  useEffect(() => {
    if (prompt && typeof window !== "undefined") {
      requestAnimationFrame(() => setInput(prompt))
    }
  }, [prompt, setInput])

  // Saves the whole conversation once a reply settles (finished, stopped or
  // failed), under the chat it belongs to. One complete write, so a new
  // chat can never be left with only half of its messages.
  const lastStatusRef = useRef(status)
  useEffect(() => {
    const was = lastStatusRef.current
    lastStatusRef.current = status
    const settled =
      (was === "streaming" || was === "submitted") &&
      (status === "ready" || status === "error")
    const id = activeChatIdRef.current
    if (!settled || !id || messages.length === 0) return
    // Switched to another chat while the reply finished: these messages
    // belong to the open chat, never write them under the old one.
    if (chatId && chatId !== id) return
    void cacheMessages(id, messages)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chatId is read, not a trigger
  }, [status, messages])

  // Reset messages when the route changes from a chat to home. This runs
  // after the route change, not during render, and ignores a first message
  // being sent from home (where the route is still null).
  useLayoutEffect(() => {
    const previousRoute = routeChatIdRef.current
    routeChatIdRef.current = chatId
    if (previousRoute !== null && chatId === null && messages.length > 0) {
      setMessages([])
    }
  }, [chatId, messages.length, setMessages])

  // Submit action
  const submit = useCallback(async (): Promise<boolean> => {
    if (isSubmitting || status === "submitted" || status === "streaming") {
      return false
    }

    clearAutoRetry()
    autoRetriedRef.current = false
    setChatError(null)
    const attemptId = newErrorReference()

    // Checked before anything is sent or cleared: an oversized message keeps
    // its text in the composer, and no empty chat is created for it.
    if (input.length > MESSAGE_MAX_LENGTH) {
      setChatError({
        ...describeChatError({
          phase: "send",
          raw: "message_too_long",
          requestId: attemptId,
        }),
        message: `That message is too long. Keep it under ${MESSAGE_MAX_LENGTH.toLocaleString()} characters, or split it into two.`,
      })
      return false
    }

    abortSubmitRef.current = false
    // Sending is acceptance: record it before the first message can render.
    acceptTerms()
    setIsSubmitting(true)

    // The message appears before the guest/usage checks. The composer can
    // then move with the new message already on screen instead of dropping
    // onto an empty conversation for the length of a network round trip.
    const optimisticId = `optimistic-${Date.now().toString()}`
    const optimisticAttachments =
      files.length > 0 ? createOptimisticAttachments(files) : []

    const optimisticMessage = {
      id: optimisticId,
      content: input,
      role: "user" as const,
      createdAt: new Date(),
      experimental_attachments:
        optimisticAttachments.length > 0 ? optimisticAttachments : undefined,
    }

    const submittedFiles = [...files]
    setMessages((prev) => [...prev, optimisticMessage])
    setInput("")
    setFiles([])
    hasSentFirstMessageRef.current = true

    // Distinguishes a failure before the request went out (safe to restore
    // the draft and retry) from one after it started (the reply card owns it).
    let reachedSend = false

    try {
      const uid = await getOrCreateGuestUserId(user)
      if (abortSubmitRef.current) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId))
        cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
        setInput(input)
        if (submittedFiles.length) setFiles(submittedFiles)
        return false
      }

      if (!uid) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId))
        cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
        setInput(input)
        if (submittedFiles.length) setFiles(submittedFiles)
        setChatError(
          describeChatError({
            phase: "send",
            raw: "sign in required",
            requestId: attemptId,
          })
        )
        return false
      }

      const allowed = await checkLimitsAndNotify(uid)
      if (!allowed || abortSubmitRef.current) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId))
        cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
        setInput(input)
        if (submittedFiles.length) setFiles(submittedFiles)
        return false
      }

      const currentChatId = await ensureChatExists(
        uid,
        input.trim() || submittedFiles[0]?.name || "New chat"
      )
      if (!currentChatId || abortSubmitRef.current) {
        setMessages((prev) => prev.filter((msg) => msg.id !== optimisticId))
        cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
        if (!currentChatId) {
          setInput(input)
          if (submittedFiles.length) setFiles(submittedFiles)
          setChatError(
            describeChatError({
              phase: "send",
              raw: "fetch failed",
              requestId: attemptId,
            })
          )
        }
        return false
      }

      prevChatIdRef.current = currentChatId

      let attachments: Attachment[] | null = []
      if (submittedFiles.length > 0) {
        attachments = await handleFileUploads(uid, currentChatId)
        if (attachments === null || abortSubmitRef.current) {
          setMessages((prev) => prev.filter((m) => m.id !== optimisticId))
          cleanupOptimisticAttachments(
            optimisticMessage.experimental_attachments
          )
          if (!abortSubmitRef.current) {
            setInput(input)
            setFiles(submittedFiles)
            setChatError(
              describeChatError({
                phase: "send",
                raw: "attachment upload failed",
                requestId: attemptId,
              })
            )
          }
          return false
        }
      }

      if (abortSubmitRef.current) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId))
        cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
        return false
      }

      activeChatIdRef.current = currentChatId
      const options = {
        body: {
          chatId: currentChatId,
          userId: uid,
          model: selectedModel,
          isAuthenticated,
          systemPrompt: systemPrompt || SYSTEM_PROMPT_DEFAULT,
          enableSearch,
          thinkingEffort: thinkingEffortSupported ? getThinkingEffort() : null,
        },
        experimental_attachments: attachments || undefined,
      }

      // Swap the placeholder for the real message in one go: remove it,
      // then wait until useChat has added the real one (it prepares
      // attachments first), so the list is never briefly empty and the
      // home greeting never flashes back.
      setMessages((prev) => prev.filter((msg) => msg.id !== optimisticId))
      reachedSend = true
      await handleSubmit(undefined, options)
      cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
      cacheAndAddMessage({
        ...optimisticMessage,
        experimental_attachments:
          attachments && attachments.length > 0
            ? attachments
            : optimisticMessage.experimental_attachments,
      })
      clearDraft()

      if (messages.length > 0) {
        bumpChat(currentChatId)
      }
      return true
    } catch (error) {
      setMessages((prev) => prev.filter((msg) => msg.id !== optimisticId))
      cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
      if (abortSubmitRef.current) return false

      let message =
        error instanceof Error
          ? error.message
          : "Couldn't send that message. Try again."
      let code = ""
      let status = Number(
        (error as { status?: unknown; statusCode?: unknown })?.status ??
          (error as { statusCode?: unknown })?.statusCode ??
          0
      )
      if (!Number.isFinite(status)) status = 0
      let retryAfterMs = 0
      try {
        const parsed = JSON.parse(message)
        const nested = parsed?.error
        code = String(parsed?.code ?? nested?.code ?? "")
        status = Number(
          parsed?.status ?? parsed?.statusCode ?? nested?.status ?? 0
        )
        const retry =
          parsed?.retryAfterMs ??
          parsed?.retryAfter ??
          parsed?.retry_after ??
          nested?.retryAfterMs ??
          nested?.retryAfter ??
          nested?.retry_after
        if (typeof retry === "number" && Number.isFinite(retry)) {
          retryAfterMs = retry < 1000 ? retry * 1000 : retry
        }
        message =
          (typeof nested === "string" ? nested : null) ||
          (typeof nested?.message === "string" ? nested.message : null) ||
          (typeof parsed?.message === "string" ? parsed.message : null) ||
          message
      } catch {
        // The message is already plain text.
      }

      const lastUser = [...messagesRef.current]
        .reverse()
        .find((m) => m.role === "user")
      const described = describeChatError({
        phase: reachedSend ? "reply" : "send",
        raw: message,
        code,
        status,
        requestId:
          clientIdOf(lastUser?.id) || clientIdOf(optimisticId) || attemptId,
        retryAfterMs,
      })

      if (!reachedSend) {
        // Nothing left the device: put the prompt (and files) back so the
        // card's retry is a real retry, not a fresh empty send.
        setInput(input)
        if (submittedFiles.length) setFiles(submittedFiles)
        applyError(described)
      } else {
        // The stream error already set the card through handleError; keep the
        // first, specific message if it did.
        applyError(described)
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }, [
    user,
    files,
    createOptimisticAttachments,
    input,
    setMessages,
    setInput,
    setFiles,
    checkLimitsAndNotify,
    cleanupOptimisticAttachments,
    ensureChatExists,
    handleFileUploads,
    selectedModel,
    thinkingEffortSupported,
    isAuthenticated,
    systemPrompt,
    enableSearch,
    handleSubmit,
    cacheAndAddMessage,
    clearDraft,
    messages.length,
    bumpChat,
    isSubmitting,
    status,
    clearAutoRetry,
    acceptTerms,
    applyError,
  ])

  const submitEdit = useCallback(
    async (messageId: string, newContent: string) => {
      // Block edits while sending/streaming
      if (isSubmitting || status === "submitted" || status === "streaming") {
        toast({
          title: "Please wait until the current message finishes sending.",
          status: "error",
        })
        return
      }

      clearAutoRetry()
      setChatError(null)
      acceptTerms()

      if (!newContent.trim()) return

      if (!chatId) {
        toast({ title: "Missing chat.", status: "error" })
        return
      }

      // Find edited message
      const editIndex = messages.findIndex(
        (m) => String(m.id) === String(messageId)
      )
      if (editIndex === -1) {
        toast({ title: "Message not found", status: "error" })
        return
      }

      const target = messages[editIndex]
      const cutoffIso = target?.createdAt?.toISOString()
      if (!cutoffIso) {
        console.error("Unable to locate message timestamp.")
        return
      }

      if (newContent.length > MESSAGE_MAX_LENGTH) {
        toast({
          title: `The message you submitted was too long, please submit something shorter. (Max ${MESSAGE_MAX_LENGTH} characters)`,
          status: "error",
        })
        return
      }

      // Store original messages for potential rollback
      const originalMessages = [...messages]

      const optimisticId = `optimistic-edit-${Date.now().toString()}`
      const optimisticEditedMessage = {
        id: optimisticId,
        content: newContent,
        role: "user" as const,
        createdAt: new Date(),
        experimental_attachments: target.experimental_attachments || undefined,
      }

      try {
        const trimmedMessages = messages.slice(0, editIndex)
        setMessages([...trimmedMessages, optimisticEditedMessage])

        try {
          const { writeToIndexedDB } = await import("@/lib/chat-store/persist")
          await writeToIndexedDB("messages", {
            id: chatId,
            messages: trimmedMessages,
          })
        } catch {}

        // Get user validation
        const uid = await getOrCreateGuestUserId(user)
        if (!uid) {
          setMessages(originalMessages)
          toast({ title: "Please sign in and try again.", status: "error" })
          return
        }

        const allowed = await checkLimitsAndNotify(uid)
        if (!allowed) {
          setMessages(originalMessages)
          return
        }

        const currentChatId = await ensureChatExists(uid, newContent)
        if (!currentChatId) {
          setMessages(originalMessages)
          return
        }

        prevChatIdRef.current = currentChatId
        activeChatIdRef.current = currentChatId

        const options = {
          body: {
            chatId: currentChatId,
            userId: uid,
            model: selectedModel,
            isAuthenticated,
            systemPrompt: systemPrompt || SYSTEM_PROMPT_DEFAULT,
            enableSearch,
            thinkingEffort: thinkingEffortSupported
              ? getThinkingEffort()
              : null,
            editCutoffTimestamp: cutoffIso, // Backend will delete messages from this timestamp
          },
          experimental_attachments:
            target.experimental_attachments || undefined,
        }

        // If this is an edit of the very first user message, update chat title
        if (editIndex === 0 && target.role === "user") {
          try {
            await updateTitle(currentChatId, newContent)
          } catch {}
        }

        append(
          {
            role: "user",
            content: newContent,
          },
          options
        )

        // Remove optimistic message
        setMessages((prev) => prev.filter((msg) => msg.id !== optimisticId))

        bumpChat(currentChatId)
      } catch (error) {
        setMessages(originalMessages)
        setChatError({
          ...describeChatError({
            phase: "reply",
            raw: error instanceof Error ? error.message : "",
            requestId: messageId,
          }),
          title: "Couldn't apply that edit",
          retry: null,
        })
      }
    },
    [
      chatId,
      messages,
      user,
      checkLimitsAndNotify,
      ensureChatExists,
      selectedModel,
      thinkingEffortSupported,
      isAuthenticated,
      systemPrompt,
      enableSearch,
      append,
      setMessages,
      bumpChat,
      updateTitle,
      isSubmitting,
      status,
      clearAutoRetry,
      acceptTerms,
    ]
  )

  // Handle suggestion
  const handleSuggestion = useCallback(
    async (suggestion: string): Promise<boolean> => {
      if (isSubmitting || status === "submitted" || status === "streaming") {
        return false
      }

      clearAutoRetry()
      setChatError(null)
      acceptTerms()
      setIsSubmitting(true)
      const optimisticId = `optimistic-${Date.now().toString()}`
      const optimisticMessage = {
        id: optimisticId,
        content: suggestion,
        role: "user" as const,
        createdAt: new Date(),
      }

      setMessages((prev) => [...prev, optimisticMessage])

      try {
        const uid = await getOrCreateGuestUserId(user)

        if (!uid) {
          setMessages((prev) => prev.filter((msg) => msg.id !== optimisticId))
          return false
        }

        const allowed = await checkLimitsAndNotify(uid)
        if (!allowed) {
          setMessages((prev) => prev.filter((m) => m.id !== optimisticId))
          return false
        }

        const currentChatId = await ensureChatExists(uid, suggestion)

        if (!currentChatId) {
          setMessages((prev) => prev.filter((msg) => msg.id !== optimisticId))
          return false
        }

        prevChatIdRef.current = currentChatId
        activeChatIdRef.current = currentChatId

        const options = {
          body: {
            chatId: currentChatId,
            userId: uid,
            model: selectedModel,
            isAuthenticated,
            systemPrompt: SYSTEM_PROMPT_DEFAULT,
            thinkingEffort: thinkingEffortSupported
              ? getThinkingEffort()
              : null,
          },
        }

        // The placeholder leaves before the real message goes in, so the
        // request and the stream both start from one consistent list.
        setMessages((prev) => prev.filter((msg) => msg.id !== optimisticId))
        void append(
          {
            role: "user",
            content: suggestion,
          },
          options
        )
        return true
      } catch (error) {
        setMessages((prev) => prev.filter((msg) => msg.id !== optimisticId))
        setChatError({
          ...describeChatError({
            phase: "reply",
            raw: error instanceof Error ? error.message : "",
            requestId: optimisticId,
          }),
          title: "Couldn't send that choice",
          retry: null,
        })
        return false
      } finally {
        setIsSubmitting(false)
      }
    },
    [
      ensureChatExists,
      selectedModel,
      thinkingEffortSupported,
      user,
      append,
      checkLimitsAndNotify,
      isAuthenticated,
      setMessages,
      isSubmitting,
      status,
      clearAutoRetry,
      acceptTerms,
    ]
  )

  // Handle reload
  const handleReload = useCallback(async () => {
    if (
      reloadingRef.current ||
      status === "streaming" ||
      status === "submitted" ||
      isSubmitting
    ) {
      return false
    }

    clearAutoRetry()
    setChatError(null)
    reloadingRef.current = true
    try {
      const uid = await getOrCreateGuestUserId(user)
      if (!uid) {
        reloadingRef.current = false
        return false
      }

      const options = {
        body: {
          chatId,
          userId: uid,
          model: selectedModel,
          isAuthenticated,
          systemPrompt: systemPrompt || SYSTEM_PROMPT_DEFAULT,
          thinkingEffort: thinkingEffortSupported ? getThinkingEffort() : null,
        },
      }

      reload(options)
      window.setTimeout(() => {
        reloadingRef.current = false
      }, 1000)
    } catch {
      reloadingRef.current = false
    }
  }, [
    user,
    chatId,
    selectedModel,
    thinkingEffortSupported,
    isAuthenticated,
    systemPrompt,
    reload,
    status,
    isSubmitting,
    clearAutoRetry,
  ])

  // Answer the last question again with a given search depth (a confirmed
  // Deep Research run).
  const retryWith = useCallback(
    async (depth: SearchDepth) => {
      if (status === "streaming" || status === "submitted" || isSubmitting)
        return
      const uid = await getOrCreateGuestUserId(user)
      if (!uid) return
      reload({
        body: {
          chatId,
          userId: uid,
          model: selectedModel,
          isAuthenticated,
          systemPrompt: systemPrompt || SYSTEM_PROMPT_DEFAULT,
          thinkingEffort: thinkingEffortSupported ? getThinkingEffort() : null,
          searchDepth: depth,
          deepConfirmed: depth === "deep",
        },
      })
    },
    [
      status,
      isSubmitting,
      user,
      reload,
      chatId,
      selectedModel,
      isAuthenticated,
      systemPrompt,
      thinkingEffortSupported,
    ]
  )
  useEffect(() => {
    retryWithRef.current = (depth) => void retryWith(depth)
    reloadRef.current = () => void handleReload()
  }, [retryWith, handleReload])

  useEffect(() => {
    messagesRef.current = messages
    // Any token, activity update or status change proves the stream is alive.
    lastStreamActivityRef.current = Date.now()
  }, [messages, status])

  // A stream that never closes leaves the composer spinning forever. Stop a
  // genuinely silent connection and offer the normal reply retry; the server
  // still owns the shorter model-stall timeout, so this only catches a dead
  // browser-to-server connection.
  useEffect(() => {
    if (status !== "submitted" && status !== "streaming") return
    const timer = window.setInterval(() => {
      const last = messagesRef.current[messagesRef.current.length - 1]
      const partial =
        last?.role === "assistant" &&
        String(last.content ?? "").trim().length > 0
      const limit = partial ? STREAM_BETWEEN_EVENTS_MS : STREAM_FIRST_EVENT_MS
      if (Date.now() - lastStreamActivityRef.current < limit) return
      window.clearInterval(timer)
      stopGeneration()
      const lastUser = [...messagesRef.current]
        .reverse()
        .find((message) => message.role === "user")
      const described = describeChatError({
        phase: "reply",
        raw: "The answer stopped arriving.",
        code: "stalled",
        status: 504,
        requestId: clientIdOf(lastUser?.id) || newErrorReference(),
      })
      setChatError({
        ...described,
        title: "The answer stopped",
        message:
          "The connection went quiet before the answer finished. Try again.",
      })
    }, STREAM_WATCH_MS)
    return () => window.clearInterval(timer)
  }, [status, stopGeneration])

  useEffect(() => clearAutoRetry, [clearAutoRetry])

  // Restore a stored draft once it has been read after mount (see useChatDraft).
  useEffect(() => {
    if (draftValue) setInput(draftValue)
  }, [draftValue, setInput])

  // Handle input change - now with access to the real setInput function!
  const { setDraftValue } = useChatDraft(chatId)
  const handleInputChange = useCallback(
    (value: string) => {
      setInput(value)
      setDraftValue(value)
    },
    [setInput, setDraftValue]
  )

  return {
    // Chat state
    messages,
    input,
    handleSubmit,
    status,
    error,
    chatError,
    clearChatError,
    reload,
    stop: stopGeneration,
    setMessages,
    setInput,
    append,
    isAuthenticated,
    systemPrompt,
    hasSentFirstMessageRef,

    // Component state
    isSubmitting,
    setIsSubmitting,
    hasDialogAuth,
    setHasDialogAuth,
    enableSearch,
    setEnableSearch,
    searchDepth,
    setSearchDepth,

    // Actions
    submit,
    handleSuggestion,
    handleReload,
    handleInputChange,
    submitEdit,
  }
}
