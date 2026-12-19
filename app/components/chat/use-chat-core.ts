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
import { onePerId } from "@/lib/chat-store/messages/dedupe"
import { withFinishedReply } from "@/lib/chat-store/messages/settle"
import { MESSAGE_MAX_LENGTH, SYSTEM_PROMPT_DEFAULT } from "@/lib/config"
import { imageApi } from "@/lib/create-image/api"
import { CHAT_MODEL3D } from "@/lib/create3d/chat"
import { CHAT_IMAGE, chatImageOf } from "@/lib/create-image/chat"
import { imageIntent } from "@/lib/create-image/intent"
import { csrfToken } from "@/lib/fetch"
import { Attachment } from "@/lib/file-handling"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { isAdultConfirmed } from "@/lib/orlon/adult"
import { isOrlonImage, prepareOrlonAttachments } from "@/lib/orlon/attachments"
import { accountMemoryScope, updateLocalMemoriesFromTurn } from "@/lib/orlon/client-memory"
import { useModel } from "@/lib/model-store/provider"
import { conversationOf, ORLON_ANNOTATION } from "@/lib/orlon/chat-annotations"
import { useTermsAcceptance } from "@/lib/orlon/terms-provider"
import { API_ROUTE_CHAT } from "@/lib/routes"
import { supportsThinkingEffort } from "@/lib/thinking-effort/config"
import { getThinkingEffort } from "@/lib/thinking-effort/store"
import { useCustomInstructions } from "@/lib/user-preference-store/device-values"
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

type ImageRequest = { imageMode: true; remixId?: string; referenceId?: string }

/** A dead connection has no error event: notice when the stream goes quiet.
 * These are deliberately longer than the server's own model-stall limits so
 * the server gets the first chance to recover. */
const STREAM_FIRST_EVENT_MS = 180_000
const STREAM_BETWEEN_EVENTS_MS = 120_000
const STREAM_WATCH_MS = 5_000
// Long enough for useChat's trailing throttled update (32ms) to render.
const SETTLE_FLUSH_MS = 250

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
  const [pendingMessage, setPendingMessage] = useState<Message | null>(null)
  const [hasDialogAuth, setHasDialogAuth] = useState(false)
  const [enableSearch, setEnableSearch] = useState(false)
  // How hard Orlon searches: "auto" lets it decide. Deep Research is a
  // one-off choice and goes back to auto once that answer is in.
  const [searchDepth, setSearchDepth] = useState<SearchDepth>("auto")
  // Shown in the conversation, with a retry where one makes sense. A toast
  // alone left failures visible only in the console.
  const [chatError, setChatError] = useState<ChatError | null>(null)
  // A problem with what was typed, shown in the conversation's own inline
  // notice above the composer. A floating toast for "that message is too long"
  // appears over whatever the person is looking at, and on a narrow window it
  // covers the sidebar. Nothing is sent, so there is nothing to retry.
  const noteIssue = useCallback((raw: string, code = "") => {
    setChatError({
      ...describeChatError({ phase: "send", raw, code }),
      retry: null,
      scope: "send",
    })
  }, [])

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
  const activeModel = models.find((model) => model.id === selectedModel)
  // Only send the chosen level when the selected model can use it.
  const thinkingEffortSupported = supportsThinkingEffort(activeModel)
  // Uncensored models are adult-only and the server refuses every turn that
  // does not carry the confirmation. It is read at send time, not captured
  // once, because the person may confirm in another tab.
  const uncensoredModel = activeModel?.uncensored === true
  const adultConfirmation = useCallback(
    () => uncensoredModel && isAdultConfirmed(),
    [uncensoredModel]
  )

  // Refs and derived state
  const hasSentFirstMessageRef = useRef(false)
  const reloadingRef = useRef(false)
  const previousImageRequest = useRef<{ prompt: string; options: ImageRequest } | null>(null)
  const activeImageJob = useRef<string | null>(null)
  const finishedReplyRef = useRef<Message | null>(null)
  const abortSubmitRef = useRef(false)
  const prevChatIdRef = useRef<string | null>(chatId)
  const routeChatIdRef = useRef<string | null>(chatId)
  // The chat this conversation belongs to, known from the moment a message
  // is sent (before the address changes to /c/<id>).
  const activeChatIdRef = useRef<string | null>(chatId)
  if (chatId) activeChatIdRef.current = chatId
  const { account: orlonAccount } = useOrlonAccount()
  const isAuthenticated = useMemo(
    () =>
      Boolean(
        (user?.id && !user?.anonymous) || orlonAccount.state === "signedIn"
      ),
    [user?.id, user?.anonymous, orlonAccount.state]
  )
  // Local memories are private to a person. In Orlon-only deployments the
  // Supabase profile is a shared "guest" row, so scope by the Orlon account
  // first and fall back to the Supabase id or guest.
  const memoryScope =
    orlonAccount.state === "signedIn"
      ? accountMemoryScope(orlonAccount.user.username)
      : (user?.id ?? "guest")
  // Custom instructions from Settings > Personalization come first; the
  // server passes anything other than the default on as the person's own
  // instructions.
  const customInstructions = useCustomInstructions()
  const systemPrompt = useMemo(
    () =>
      customInstructions || user?.system_prompt || SYSTEM_PROMPT_DEFAULT,
    [customInstructions, user?.system_prompt]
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

  const fetchChat = useCallback<typeof fetch>(async (resource, options) => {
    const raw = options?.body
    if (typeof raw !== "string") return fetch(resource, options)

    // Every chat request carries the CSRF token. The server decides on its own
    // whether a turn is a picture request (the same shared classifier the
    // client uses), and it can only do that if the token is already there when
    // it forwards the request to the image service. It is one small header and
    // it makes server-side routing possible at all.
    if (!csrfToken()) await fetch("/api/csrf", { signal: options?.signal })
    const headers = new Headers(options?.headers)
    const token = csrfToken()
    if (token) headers.set("x-csrf-token", token)

    // Strip bulky media payloads from generated image/3D annotations before
    // sending history to /api/chat, while keeping the tiny `title` on generated
    // images so follow-ups ("make the last one warmer") still know the subject.
    let body = raw
    if (raw.includes(CHAT_IMAGE) || raw.includes(CHAT_MODEL3D)) {
      const parsed = JSON.parse(raw) as { messages?: Message[] }
      for (const message of parsed.messages ?? []) {
        if (!Array.isArray(message.annotations)) continue
        const next: unknown[] = []
        for (const annotation of message.annotations) {
          if (!annotation || typeof annotation !== "object" || !("type" in annotation)) {
            next.push(annotation)
            continue
          }
          const rec = annotation as Record<string, unknown>
          if (rec.type === CHAT_MODEL3D) continue
          if (rec.type === CHAT_IMAGE) {
            if (typeof rec.title === "string" && rec.title.trim()) {
              next.push({ type: CHAT_IMAGE, title: rec.title.trim().slice(0, 200) })
            }
            continue
          }
          next.push(annotation)
        }
        message.annotations = next as Message["annotations"]
      }
      body = JSON.stringify(parsed)
    }

    let imageJob: string | null = null
    if (raw.includes('"imageMode":true')) {
      try {
        imageJob = (JSON.parse(raw) as { imageJobId?: string }).imageJobId ?? null
      } catch {
        imageJob = null
      }
    }
    activeImageJob.current = imageJob
    return fetch(resource, { ...options, headers, body })
  }, [])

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
      activeImageJob.current = null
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
        surface: previousImageRequest.current ? "image" : "chat",
        raw: errorMsg,
        code: errorCode,
        status: errorStatus,
        requestId,
        retryAfterMs,
      })

      if (
        !previousImageRequest.current &&
        errorCode !== "startup_unknown" &&
        errorCode !== "stream_stalled" &&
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
    fetch: fetchChat,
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
    // Batch token state updates to one 60Hz frame so long replies do not force a
    // React commit per provider chunk while keeping streaming smooth.
    experimental_throttle: 16,
    initialMessages,
    initialInput: draftValue,
    onFinish: async (m) => {
      // The complete reply. The rendered list can still be one throttled
      // update behind when the status settles, so the save uses this copy.
      finishedReplyRef.current = m
      activeImageJob.current = null
      // Flush the settled message (and any final CHAT_IMAGE annotation) into
      // live React state right away so throttled stream batching never hides it.
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        if (
          last &&
          last.id === m.id &&
          last.content === m.content &&
          (last.annotations?.length ?? 0) === (m.annotations?.length ?? 0)
        ) {
          return prev
        }
        return withFinishedReply(prev, m)
      })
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

  const stopGeneration = useCallback(
    (markStopped = true) => {
      abortSubmitRef.current = true
      if (activeImageJob.current) {
        void imageApi.stop(activeImageJob.current)
        activeImageJob.current = null
      }
      stop()
      if (!markStopped) return
      if (status !== "streaming" && status !== "submitted") return
      setMessages((prev) => {
        if (!prev.length) return prev
        const last = prev[prev.length - 1]
        const stoppedNote = { type: ORLON_ANNOTATION.stopped, stopped: true }
        if (last.role === "assistant") {
          const existing = Array.isArray(last.annotations)
            ? last.annotations
            : []
          const already = existing.some(
            (a) =>
              Boolean(a) &&
              typeof a === "object" &&
              (a as { type?: unknown }).type === ORLON_ANNOTATION.stopped
          )
          if (already) return prev
          const updated = prev.slice()
          updated[updated.length - 1] = {
            ...last,
            annotations: [...existing, stoppedNote],
          }
          return updated
        }
        if (last.role === "user") {
          return [
            ...prev,
            {
              id: generateUUID(),
              role: "assistant",
              content: "",
              createdAt: new Date(),
              annotations: [stoppedNote],
            },
          ]
        }
        return prev
      })
    },
    [setMessages, status, stop]
  )

  // Handle search params on mount
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (prompt) {
        setInput(prompt)
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [prompt, setInput])

  // Saves the whole conversation once a reply settles (finished, stopped or
  // failed), under the chat it belongs to. One complete write, so a new
  // chat can never be left with only half of its messages.
  //
  // `useChat` throttles message updates, and its status turns "ready" before
  // the last throttled update renders. Saving only the rendered list here
  // stored replies without their final text and final annotations: complete
  // on screen, cut short after a refresh. So the save merges in the message
  // onFinish received, and saves once more after the throttle has flushed,
  // which also covers stops and errors (no onFinish, but late text).
  const lastStatusRef = useRef(status)
  const latestMessagesRef = useRef(messages)
  useLayoutEffect(() => {
    latestMessagesRef.current = messages
  }, [messages])
  useEffect(() => {
    const was = lastStatusRef.current
    lastStatusRef.current = status
    if (status === "submitted") finishedReplyRef.current = null
    const settled =
      (was === "streaming" || was === "submitted") &&
      (status === "ready" || status === "error")
    const id = activeChatIdRef.current
    if (!settled || !id || messages.length === 0) return
    // Switched to another chat while the reply finished: these messages
    // belong to the open chat, never write them under the old one.
    if (chatId && chatId !== id) return
    const save = () => {
      if (activeChatIdRef.current !== id) return
      const list = latestMessagesRef.current
      if (list.length === 0) return
      void cacheMessages(id, withFinishedReply(list, finishedReplyRef.current))
    }
    save()
    const late = setTimeout(save, SETTLE_FLUSH_MS)
    return () => {
      clearTimeout(late)
      // Leaving before the late save: write what is known now.
      save()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chatId is read, not a trigger
  }, [status])

  // Reset messages when the route changes from a chat to home. This runs
  // after the route change, not during render, and ignores a first message
  // being sent from home (where the route is still null).
  useLayoutEffect(() => {
    const previousRoute = routeChatIdRef.current
    routeChatIdRef.current = chatId
    if (previousRoute !== null && chatId === null) {
      activeChatIdRef.current = null
      prevChatIdRef.current = null
      hasSentFirstMessageRef.current = false
      setPendingMessage(null)
      clearChatError()
      if (messages.length > 0) setMessages([])
    }
  }, [chatId, clearChatError, messages.length, setMessages])

  // Also reset when the person clicks "New chat" while already on `/`
  // (for example, a guest whose address stayed on `/` after their first send).
  useEffect(() => {
    const onNewChat = () => {
      stopGeneration(false)
      activeChatIdRef.current = null
      prevChatIdRef.current = null
      routeChatIdRef.current = null
      hasSentFirstMessageRef.current = false
      setIsSubmitting(false)
      setPendingMessage(null)
      clearChatError()
      setMessages([])
    }
    window.addEventListener("orlon:new-chat", onNewChat)
    window.addEventListener("orlon:chats-reset", onNewChat)
    return () => {
      window.removeEventListener("orlon:new-chat", onNewChat)
      window.removeEventListener("orlon:chats-reset", onNewChat)
    }
  }, [clearChatError, setMessages, stopGeneration])

  // Submit action
  const submit = useCallback(async (imageRequest?: ImageRequest): Promise<boolean> => {
    if (isSubmitting || status === "submitted" || status === "streaming") {
      return false
    }

    clearAutoRetry()
    autoRetriedRef.current = false
    setChatError(null)
    const attemptId = newErrorReference()
    if (imageRequest && !input.trim()) {
      noteIssue("Describe the image you want to make.", "image_prompt_required")
      return false
    }
    if (imageRequest && files.length > 1) {
      noteIssue(
        "Image generation can use one reference image. Remove the extra image and try again.",
        "image_reference_limit"
      )
      return false
    }
    if (imageRequest && files.some((file) => !isOrlonImage(file))) {
      noteIssue(
        "Image generation only accepts one JPEG, PNG or WebP image as a reference. Remove the other files and try again.",
        "image_reference_invalid"
      )
      return false
    }
    previousImageRequest.current = imageRequest
      ? { prompt: input, options: imageRequest }
      : null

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
    const optimisticId = generateUUID()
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
    setPendingMessage(optimisticMessage)
    setInput("")
    setFiles([])
    hasSentFirstMessageRef.current = true

    // Distinguishes a failure before the request went out (safe to restore
    // the draft and retry) from one after it started (the reply card owns it).
    let reachedSend = false

    try {
      const uid = await getOrCreateGuestUserId(user)
      if (abortSubmitRef.current) {
        cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
        setInput(input)
        if (submittedFiles.length) setFiles(submittedFiles)
        return false
      }

      if (!uid) {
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

      // The allowance check and the chat creation are independent round
      // trips, and both sat between the person pressing send and the first
      // token. They run together, so a send waits for the slower one, not the
      // sum. A chat created for a send that the allowance then refuses is
      // harmless: it is the chat the next message would have used anyway.
      const chatIdPromise = ensureChatExists(
        uid,
        input.trim() || submittedFiles[0]?.name || "New chat"
      )
      const allowed = Boolean(imageRequest) || await checkLimitsAndNotify(uid)
      if (!allowed || abortSubmitRef.current) {
        void chatIdPromise.catch(() => null)
        cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
        setInput(input)
        if (submittedFiles.length) setFiles(submittedFiles)
        return false
      }

      const currentChatId = await chatIdPromise
      if (!currentChatId || abortSubmitRef.current) {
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
        if (imageRequest) {
          const prepared = await prepareOrlonAttachments(submittedFiles)
          attachments = prepared.attachments.length ? prepared.attachments : null
        } else {
          attachments = await handleFileUploads(uid, currentChatId)
        }
        if (attachments === null || abortSubmitRef.current) {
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
        cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
        return false
      }

      activeChatIdRef.current = currentChatId
      const localMemories = updateLocalMemoriesFromTurn(
        optimisticMessage.content,
        memoryScope
      )
      const options = {
        body: {
          chatId: currentChatId,
          userId: uid,
          model: selectedModel,
          isAuthenticated,
          ...(localMemories.length ? { localMemories } : {}),
          ...(imageRequest && { ...imageRequest, imageJobId: optimisticId }),
          ...(adultConfirmation() ? { quark_adult: true } : {}),
          systemPrompt: systemPrompt || SYSTEM_PROMPT_DEFAULT,
          enableSearch,
          thinkingEffort: thinkingEffortSupported ? getThinkingEffort() : null,
        },
      }

      const message = {
        ...optimisticMessage,
        experimental_attachments: attachments?.length ? attachments : undefined,
      }
      setPendingMessage(message)
      reachedSend = true
      void append(message, options).catch((error) => {
        setPendingMessage(null)
        handleError(error)
      })
      cleanupOptimisticAttachments(optimisticMessage.experimental_attachments)
      void cacheAndAddMessage(message)
      clearDraft()

      if (messages.length > 0) {
        bumpChat(currentChatId)
      }
      return true
    } catch (error) {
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
        surface: imageRequest ? "image" : "chat",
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
      if (!reachedSend) setPendingMessage(null)
      setIsSubmitting(false)
    }
  }, [
    user,
    files,
    createOptimisticAttachments,
    input,
    setInput,
    setFiles,
    checkLimitsAndNotify,
    cleanupOptimisticAttachments,
    ensureChatExists,
    handleFileUploads,
    selectedModel,
    adultConfirmation,
    thinkingEffortSupported,
    isAuthenticated,
    systemPrompt,
    enableSearch,
    append,
    handleError,
    cacheAndAddMessage,
    clearDraft,
    messages.length,
    bumpChat,
    isSubmitting,
    status,
    clearAutoRetry,
    acceptTerms,
    applyError,
    noteIssue,
  ])

  const submitEdit = useCallback(
    async (messageId: string, newContent: string) => {
      previousImageRequest.current = null
      // Block edits while sending/streaming
      if (isSubmitting || status === "submitted" || status === "streaming") {
        noteIssue("Please wait until the current message finishes sending.")
        return
      }

      clearAutoRetry()
      setChatError(null)
      acceptTerms()

      if (!newContent.trim()) return

      const targetChatId = chatId ?? activeChatIdRef.current
      if (!targetChatId) {
        noteIssue("This chat could not be found. Start a new chat.")
        return
      }

      // Find edited message
      const editIndex = messages.findIndex(
        (m) => String(m.id) === String(messageId)
      )
      if (editIndex === -1) {
        noteIssue("That message could not be found.")
        return
      }

      const target = messages[editIndex]
      const targetDate = target?.createdAt
      const cutoffIso =
        targetDate && !Number.isNaN(targetDate.getTime())
          ? targetDate.toISOString()
          : undefined
      if (!cutoffIso) {
        console.error("Unable to locate message timestamp.")
        return
      }

      if (newContent.length > MESSAGE_MAX_LENGTH) {
        noteIssue(
          `That message is too long. Keep it under ${MESSAGE_MAX_LENGTH.toLocaleString()} characters.`
        )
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
        setMessages(trimmedMessages)

        try {
          const { writeToIndexedDBStrict } = await import(
            "@/lib/chat-store/persist"
          )
          await writeToIndexedDBStrict("messages", {
            id: targetChatId,
            messages: trimmedMessages,
          })
        } catch {
          setMessages(originalMessages)
          throw new Error("Failed to save edit")
        }

        // Get user validation
        const uid = await getOrCreateGuestUserId(user)
        if (!uid) {
          setMessages(originalMessages)
          noteIssue("Please sign in and try again.")
          return
        }

        const allowed = await checkLimitsAndNotify(uid)
        if (!allowed) {
          setMessages(originalMessages)
          return
        }

        const currentChatId = (await ensureChatExists(uid, newContent)) ?? targetChatId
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
            ...(adultConfirmation() ? { quark_adult: true } : {}),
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
      adultConfirmation,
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
      noteIssue,
    ]
  )

  // Handle suggestion
  const handleSuggestion = useCallback(
    async (suggestion: string): Promise<boolean> => {
      if (isSubmitting || status === "submitted" || status === "streaming") {
        return false
      }

      // A suggested search can also be a request to draw something.
      const imageRequest = imageIntent(suggestion).kind !== "none" ? { imageMode: true } as const : undefined
      previousImageRequest.current = imageRequest ? { prompt: suggestion, options: imageRequest } : null
      abortSubmitRef.current = false
      clearAutoRetry()
      setChatError(null)
      acceptTerms()
      setIsSubmitting(true)
      const optimisticId = generateUUID()
      const optimisticMessage = {
        id: optimisticId,
        content: suggestion,
        role: "user" as const,
        createdAt: new Date(),
      }

      setPendingMessage(optimisticMessage)
      let reachedSend = false

      try {
        const uid = await getOrCreateGuestUserId(user)

        if (!uid || abortSubmitRef.current) return false

        const allowed = Boolean(imageRequest) || await checkLimitsAndNotify(uid)
        if (!allowed || abortSubmitRef.current) return false

        const currentChatId = await ensureChatExists(uid, suggestion)

        if (!currentChatId || abortSubmitRef.current) return false

        prevChatIdRef.current = currentChatId
        activeChatIdRef.current = currentChatId

        const options = {
          body: {
            chatId: currentChatId,
            userId: uid,
            model: selectedModel,
            isAuthenticated,
            ...(adultConfirmation() ? { quark_adult: true } : {}),
            systemPrompt: systemPrompt || SYSTEM_PROMPT_DEFAULT,
            enableSearch,
            ...(imageRequest && { ...imageRequest, imageJobId: optimisticId }),
            thinkingEffort: thinkingEffortSupported
              ? getThinkingEffort()
              : null,
          },
        }

        reachedSend = true
        void append(optimisticMessage, options).catch((error) => {
          setPendingMessage(null)
          handleError(error)
        })
        void cacheAndAddMessage(optimisticMessage)
        return true
      } catch (error) {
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
        if (!reachedSend) setPendingMessage(null)
        setIsSubmitting(false)
      }
    },
    [
      ensureChatExists,
      selectedModel,
      adultConfirmation,
      thinkingEffortSupported,
      user,
      append,
      handleError,
      checkLimitsAndNotify,
      isAuthenticated,
      cacheAndAddMessage,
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

      const history = messagesRef.current
      const lastUser = history.findLast((message) => message.role === "user")
      const lastImage = chatImageOf(history.at(-1)?.annotations)
      const pending = previousImageRequest.current
      const imageRequest = pending && pending.prompt === lastUser?.content
        ? pending.options
        : lastImage ? { imageMode: true } as const : undefined
      const options = {
        body: {
          chatId: chatId ?? activeChatIdRef.current,
          userId: uid,
          model: selectedModel,
          isAuthenticated,
          ...(imageRequest && { ...imageRequest, imageJobId: generateUUID() }),
          ...(adultConfirmation() ? { quark_adult: true } : {}),
          systemPrompt: systemPrompt || SYSTEM_PROMPT_DEFAULT,
          enableSearch,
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
    adultConfirmation,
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
          chatId: chatId ?? activeChatIdRef.current,
          userId: uid,
          model: selectedModel,
          isAuthenticated,
          ...(adultConfirmation() ? { quark_adult: true } : {}),
          systemPrompt: systemPrompt || SYSTEM_PROMPT_DEFAULT,
          enableSearch: true,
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
      adultConfirmation,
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
      stopGeneration(false)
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

  // The SDK creates the network message asynchronously. Keep its preview
  // visible under the same ID until the SDK takes over that bubble.
  //
  // The list is also collapsed to one entry per id. A turn can briefly exist
  // twice under one id — the composer's preview and the SDK's copy — and a
  // conversation that renders the same message twice reads as if Enter sent it
  // twice. Collapsing here fixes the view whether or not a write was involved.
  const visibleMessages = useMemo(() => {
    const list =
      !pendingMessage || messages.some((message) => message.id === pendingMessage.id)
        ? messages
        : [...messages, pendingMessage]
    return onePerId(list)
  }, [messages, pendingMessage])

  useEffect(() => {
    if (pendingMessage && visibleMessages === messages) {
      setPendingMessage(null)
    }
  }, [messages, pendingMessage, visibleMessages])

  return {
    // Chat state
    messages: visibleMessages,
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
