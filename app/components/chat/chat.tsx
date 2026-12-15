"use client"

import { ChatInput } from "@/app/components/chat-input/chat-input"
import { ComposerDock } from "@/app/components/chat-input/composer-dock"
import { ComposerFooter } from "@/app/components/chat-input/composer-footer"
import {
  COMPOSER_MAX_WIDTH,
  COMPOSER_WELCOME_HEADING,
  COMPOSER_WELCOME_LAYOUT,
} from "@/app/components/chat-input/composer-styles"
import { Suggestions } from "@/app/components/chat-input/suggestions"
import { useModel } from "@/app/components/chat/use-model"
import { useModel as useModelCatalog } from "@/lib/model-store/provider"
import { EMPTY_PRIMARY, EmptyState } from "@/app/components/layout/empty-state"
import { useKeyShortcut } from "@/app/hooks/use-key-shortcut"
import { useChatDraft } from "@/app/hooks/use-chat-draft"
import { toast } from "@/components/ui/toast"
import { copyText } from "@/lib/clipboard"
import { ErrorNotice } from "@/components/errors/error-notice"
import {
  ScrollButton,
  type ScrollToBottomState,
} from "@/components/prompt-kit/scroll-button"
import { GreetingReveal } from "@/components/ui/greeting-reveal"
import type { MascotMood } from "@/components/icons/orlon-mascot"
import { GreetingMascotStage } from "./greeting-mascot"
import { displayAssistantText, orlonTurnOf } from "@/lib/orlon/chat-annotations"
import { AdultConfirm } from "./adult-confirm"
import { CanvasPane } from "./canvas-pane"
import { toNormalizedError } from "@/lib/chat-error"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { triggerNewChat } from "@/lib/chat-store/new-chat"
import { useChatSession } from "@/lib/chat-store/session/provider"
import { MODEL_DEFAULT, SYSTEM_PROMPT_DEFAULT } from "@/lib/config"
import { EASE_STANDARD } from "@/lib/motion"
import { chatImageOf, IMAGE_ID } from "@/lib/create-image/chat"
import { imageIntent } from "@/lib/create-image/intent"
import { isOrlonImage } from "@/lib/orlon/attachments"
import {
  DEFAULT_GREETING,
  rememberGreeting,
  rememberTimezone,
} from "@/lib/greetings"
import {
  listenForComposerDraft,
  listenForSubmissions,
} from "@/lib/orlon-ui/actions"
import { CanvasProvider } from "@/lib/orlon-ui/canvas"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useProjects } from "@/lib/projects/provider"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import { MessageSquareDashed, SquarePen } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { redirect, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useChatCore } from "./use-chat-core"
import { useChatOperations } from "./use-chat-operations"
import { useFileUpload } from "./use-file-upload"

const Conversation = dynamic(
  () => import("./conversation").then((mod) => mod.Conversation),
  { loading: () => <div className="h-full w-full" aria-busy="true" /> }
)

const FeedbackWidget = dynamic(
  () => import("./feedback-widget").then((mod) => mod.FeedbackWidget),
  { ssr: false }
)

const DialogAuth = dynamic(
  () => import("./dialog-auth").then((mod) => mod.DialogAuth),
  { ssr: false }
)

const ImageLibrary = dynamic(
  () => import("./image-library").then((mod) => mod.ImageLibrary),
  { ssr: false }
)

const INACTIVITY_SLEEP_MS = 28_000
const MASCOT_SEARCH_PHASES = new Set([
  "search",
  "recent",
  "pricing",
  "sources",
  "comparison",
  "modelPricing",
  "weather",
  "market",
  "stock",
  "data",
  "image_search",
])

export function Chat({
  greeting = DEFAULT_GREETING,
  greetingName,
}: {
  greeting?: string
  greetingName?: string | null
}) {
  // Latch the server-rendered greeting for this mount so background RSC
  // refreshes never swap the words or replay the reveal mid-load.
  const [stableGreeting] = useState(greeting)
  const { language, copy } = useChatLanguage()
  const greetingText = language === "en" ? stableGreeting : copy.welcome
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

  // The tab names the conversation you are in, not the app, so several open
  // chats stay distinguishable. A new or untitled chat keeps the app's title.
  const chatTitle = currentChat?.title?.trim() || ""
  useEffect(() => {
    document.title = chatTitle ? `${chatTitle} · Orlon` : "Orlon"
  }, [chatTitle])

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
  const [stageGrid] = useDevicePreference("stage-grid")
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
  // Uncensored models are adult-only: the confirmation is asked the moment one
  // is chosen, and never before.
  const { models: catalogModels } = useModelCatalog()
  const chosenModel = catalogModels.find((model) => model.id === selectedModel)

  // State to pass between hooks
  const [hasDialogAuth, setHasDialogAuth] = useState(false)
  const [imageLibraryOpen, setImageLibraryOpen] = useState(false)
  // Latches once the first message is on screen, so the greeting does not
  // flash back while the placeholder is swapped for the saved message.
  const [startedHere, setStartedHere] = useState(false)
  const [pendingImage, setPendingImage] = useState(false)
  const [activityTick, setActivityTick] = useState(0)
  const [sleptForKey, setSleptForKey] = useState<string | null>(null)
  const noteComposerActivity = useCallback(() => {
    setActivityTick((tick) => tick + 1)
  }, [])
  const [scrollState, setScrollState] = useState<ScrollToBottomState | null>(
    null
  )
  const { account: orlonAccount } = useOrlonAccount()
  const isAuthenticated = useMemo(
    () =>
      Boolean(
        (user?.id && !user?.anonymous) || orlonAccount.state === "signedIn"
      ),
    [user?.id, user?.anonymous, orlonAccount.state]
  )
  const systemPrompt = useMemo(
    () => user?.system_prompt || SYSTEM_PROMPT_DEFAULT,
    [user?.system_prompt]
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

  const liveSetMessagesRef = useRef<typeof setStoredMessages>(setStoredMessages)
  const updateAllMessages = useCallback<typeof setStoredMessages>(
    (updater) => {
      liveSetMessagesRef.current(updater)
      setStoredMessages(updater)
    },
    [setStoredMessages]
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
      setMessages: updateAllMessages,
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
    searchDepth,
    submit,
    handleSuggestion,
    handleReload,
    handleInputChange,
    submitEdit,
    setMessages: setLiveMessages,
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
  liveSetMessagesRef.current = setLiveMessages

  const remix = searchParams.get("remix")
  const reference = searchParams.get("reference")
  const imageToolRequested = searchParams.get("tool") === "image"
  const remixId = remix && IMAGE_ID.test(remix) ? remix : undefined
  const referenceId = reference && IMAGE_ID.test(reference) ? reference : undefined
  const imageReference = useMemo(() => {
    if (remixId) return { src: `/api/orlon/gallery/${remixId}/image`, label: "Community image" }
    if (referenceId) return { src: `/api/orlon/images/${referenceId}`, label: "Your image" }
    return null
  }, [remixId, referenceId])
  const imageLibraryRequested = searchParams.get("images") === "library"
  const openImageLibrary = useCallback(() => setImageLibraryOpen(true), [])
  const clearImageReference = useCallback(() => {
    const url = new URL(window.location.href)
    if (!["remix", "reference", "tool"].some((key) => url.searchParams.has(key))) return
    url.searchParams.delete("remix")
    url.searchParams.delete("reference")
    url.searchParams.delete("tool")
    window.history.replaceState(null, "", url)
  }, [])
  const closeImageLibrary = () => {
    setImageLibraryOpen(false)
    if (!imageLibraryRequested) return
    const url = new URL(window.location.href)
    url.searchParams.delete("images")
    window.history.replaceState(null, "", url)
  }
  // What the previous turn was about, so a follow-up that names no subject
  // ("make an icon for it", "make the last one warmer") still has one.
  const lastUserText = useMemo(() => {
    const last = [...messages].reverse().find((m) => m.role === "user")
    return typeof last?.content === "string" ? last.content.slice(0, 400) : ""
  }, [messages])
  const lastGeneratedImage = useMemo(() => {
    const last = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && chatImageOf(m.annotations))
    return chatImageOf(last?.annotations)
  }, [messages])

  const sendFromComposer = useCallback(async () => {
    const intent = imageIntent(input, {
      previousUser: lastUserText,
      previousImage: lastGeneratedImage?.title,
      hasAttachment: files.some((file) => isOrlonImage(file)),
    })
    const editReference = intent.kind === "edit" && !files.length && !remixId
      ? lastGeneratedImage?.id ?? undefined
      : undefined
    const hasImageContext = Boolean(
      imageToolRequested ||
        remixId ||
        referenceId ||
        editReference ||
        intent.kind !== "none"
    )
    setPendingImage(hasImageContext)
    const sent = await submit(hasImageContext ? {
      imageMode: true,
      remixId,
      referenceId: referenceId ?? editReference,
    } : undefined)
    if (!sent) setPendingImage(false)
    if (sent && (imageToolRequested || remixId || referenceId)) clearImageReference()
    return sent
  }, [clearImageReference, files, imageToolRequested, input, lastGeneratedImage, lastUserText, remixId, referenceId, submit])

  // Keep the persistent message store one frame behind the live stream. If
  // the address moves after the first reply, the chat page opens with the
  // conversation already there instead of an empty frame.
  useEffect(() => {
    if (messages.length > 0) setStoredMessages(messages)
  }, [messages, setStoredMessages])

  // Smart UI choices and follow-ups arrive here and go out as the person's
  // next message; the composer draft is left untouched.
  useEffect(
    () =>
      listenForSubmissions((suggestion, ...rest) => {
        setPendingImage(imageIntent(suggestion).kind !== "none")
        return handleSuggestion(suggestion, ...rest)
      }),
    [handleSuggestion]
  )

  useEffect(
    () =>
      listenForComposerDraft((quoted) => {
        const next = input.trim() ? `${quoted}${input}` : quoted
        handleInputChange(next)
        requestAnimationFrame(() => {
          const target =
            composerSurface.current?.querySelector<HTMLTextAreaElement>("textarea")
          if (!target) return
          target.focus()
          target.setSelectionRange(next.length, next.length)
        })
      }),
    [handleInputChange, input]
  )

  // Copy last assistant reply (Mod+Shift+C) and focus composer (Shift+Esc).
  useKeyShortcut(
    (e) => (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "c",
    () => {
      const last = [...messages].reverse().find((m) => m.role === "assistant")
      const raw = typeof last?.content === "string" ? last.content : ""
      const text = last ? displayAssistantText(raw, last.annotations).trim() : ""
      if (!text) return
      void copyText(text).then((ok) => {
        if (ok) toast({ title: "Copied last response", status: "success" })
      })
    }
  )
  useKeyShortcut(
    (e) => e.shiftKey && e.key === "Escape",
    () => {
      const target = composerSurface.current?.querySelector<HTMLTextAreaElement>("textarea")
      target?.focus()
    }
  )

  // Same definition the composer's stop button uses, so the ring and stop agree.
  const isGenerating =
    isSubmitting || status === "submitted" || status === "streaming"

  const [queuedMessages, setQueuedMessages] = useState<
    { id: string; text: string }[]
  >([])
  const wasGeneratingRef = useRef(false)
  const userStoppedRef = useRef(false)

  const stopWithQueueReset = useCallback(() => {
    userStoppedRef.current = true
    stop()
  }, [stop])

  // Press Escape while a reply is streaming (and no dialog/menu is open) to stop it.
  useKeyShortcut(
    (e) =>
      e.key === "Escape" &&
      !e.shiftKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      isGenerating &&
      !document.querySelector('[role="dialog"], [role="menu"], [data-state="open"][role="listbox"]'),
    () => stopWithQueueReset()
  )

  const enqueueMessage = useCallback(() => {
    const trimmed = input.trim()
    if (!trimmed || files.length > 0) return false
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setQueuedMessages((prev) => [...prev, { id, text: trimmed }])
    handleInputChange("")
    return true
  }, [files.length, handleInputChange, input])

  const removeQueuedMessage = useCallback((id: string) => {
    setQueuedMessages((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const editQueuedMessage = useCallback(
    (id: string) => {
      setQueuedMessages((prev) => {
        const target = prev.find((item) => item.id === id)
        if (!target) return prev
        const nextDraft = input.trim()
          ? `${target.text}\n${input}`
          : target.text
        handleInputChange(nextDraft)
        return prev.filter((item) => item.id !== id)
      })
      requestAnimationFrame(() => {
        composerSurface.current
          ?.querySelector<HTMLTextAreaElement>("textarea")
          ?.focus()
      })
    },
    [handleInputChange, input]
  )

  useEffect(() => {
    if (status === "submitted" || status === "streaming") {
      wasGeneratingRef.current = true
      return
    }
    if (status === "error") {
      wasGeneratingRef.current = false
      userStoppedRef.current = false
      return
    }
    if (status === "ready" && !isSubmitting && queuedMessages.length > 0) {
      if (userStoppedRef.current) {
        userStoppedRef.current = false
        wasGeneratingRef.current = false
        return
      }
      if (!wasGeneratingRef.current) return
      wasGeneratingRef.current = false
      const [next, ...rest] = queuedMessages
      setQueuedMessages(rest)
      void handleSuggestion(next.text)
    }
  }, [handleSuggestion, isSubmitting, queuedMessages, status])

  // Memoize the chat input props
  const sending =
    isSubmitting || status === "submitted" || status === "streaming"
  // Keep the greeting and the composer where they are until the first
  // message is actually on screen. Using `isSubmitting` alone moved the
  // composer onto an empty conversation before the message landed. The
  // latch keeps it from flashing back during the placeholder swap.
  const showOnboarding =
    !chatId && messages.length === 0 && !(startedHere && sending)

  const hasError = Boolean(chatError) || (!showOnboarding && status === "error")
  const lastAssistant = messages.findLast(
    (message) => message.role === "assistant"
  )
  const activeTurn = useMemo(
    () => (lastAssistant ? orlonTurnOf(lastAssistant.annotations) : null),
    [lastAssistant]
  )
  const activeStep = activeTurn?.steps.findLast(
    (step) => step.state === "active"
  )
  const activeActivityKey = `${activityTick}:${sending}:${hasError}:${input.length > 0 ? 1 : 0}:${messages.length}:${chatId ?? ""}:${enableSearch}`
  const isMascotSleeping =
    !sending && !hasError && sleptForKey === activeActivityKey

  useEffect(() => {
    if (sending || hasError) return
    const timer = window.setTimeout(() => {
      setSleptForKey(activeActivityKey)
    }, INACTIVITY_SLEEP_MS)
    return () => window.clearTimeout(timer)
  }, [activeActivityKey, hasError, sending])

  const mascotMood: MascotMood = useMemo(() => {
    if (hasError) return "error"
    if (sending) {
      if (
        activeStep?.phase === "creation" ||
        activeStep?.phase === "model3d" ||
        pendingImage
      ) {
        return "image"
      }
      if (
        activeTurn?.research ||
        searchDepth === "research" ||
        searchDepth === "deep"
      ) {
        return "research"
      }
      if (
        (activeStep && MASCOT_SEARCH_PHASES.has(activeStep.phase)) ||
        (enableSearch && status === "submitted" && !activeStep)
      ) {
        return "searching"
      }
      return status === "streaming" ? "generating" : "thinking"
    }
    if (isMascotSleeping) return "sleeping"
    if (input.trim().length > 0) return "typing"
    return "idle"
  }, [
    activeStep,
    activeTurn?.research,
    enableSearch,
    hasError,
    input,
    isMascotSleeping,
    pendingImage,
    searchDepth,
    sending,
    status,
  ])

  const chatInputProps = useMemo(
    () => ({
      value: input,
      onValueChange: handleInputChange,
      onSend: sendFromComposer,
      imageReference,
      onRemoveImageReference: clearImageReference,
      onImageLibrary: openImageLibrary,
      isSubmitting,
      files,
      onFileUpload: handleFileUpload,
      onFileRemove: handleFileRemove,
      onSelectModel: handleModelChange,
      selectedModel,
      isUserAuthenticated: isAuthenticated,
      stop: stopWithQueueReset,
      status,
      setEnableSearch,
      enableSearch,
      queuedMessages,
      onQueueMessage: enqueueMessage,
      onRemoveQueued: removeQueuedMessage,
      onEditQueued: editQueuedMessage,
      mascotMood: !showOnboarding ? mascotMood : undefined,
      onComposerActivity: noteComposerActivity,
    }),
    [
      input,
      handleInputChange,
      sendFromComposer,
      imageReference,
      clearImageReference,
      openImageLibrary,
      isSubmitting,
      files,
      handleFileUpload,
      handleFileRemove,
      handleModelChange,
      selectedModel,
      isAuthenticated,
      stopWithQueueReset,
      status,
      setEnableSearch,
      enableSearch,
      queuedMessages,
      enqueueMessage,
      removeQueuedMessage,
      editQueuedMessage,
      showOnboarding,
      mascotMood,
      noteComposerActivity,
    ]
  )
  const composerSurface = useRef<HTMLDivElement>(null)
  const onboardingPosition = useRef<{ top: number; keyboardOpen: boolean } | null>(null)

  useLayoutEffect(() => {
    const surface = composerSurface.current
    if (!surface) return

    if (showOnboarding) {
      const measure = () => {
        onboardingPosition.current = {
          top: surface.getBoundingClientRect().top,
          keyboardOpen: document.documentElement.dataset.keyboard === "open",
        }
      }
      measure()
      const observer = new ResizeObserver(measure)
      observer.observe(surface)
      const viewport = surface.closest("main")
      if (viewport) observer.observe(viewport)
      return () => observer.disconnect()
    }

    const previous = onboardingPosition.current
    onboardingPosition.current = null
    if (
      !previous || previous.keyboardOpen ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.keyboard === "open"
    ) return

    // Animate the first dock movement without projecting layout on each reply update.
    const offset = previous.top - surface.getBoundingClientRect().top
    // On phones the composer can already be docked when the greeting leaves.
    const distance = offset < -4 ? offset : -8
    const animation = surface.animate(
      [{ transform: `translateY(${distance}px)` }, { transform: "translateY(0)" }],
      { duration: offset < -4 ? 300 : 180, easing: `cubic-bezier(${EASE_STANDARD.join(",")})` }
    )
    return () => animation.cancel()
  }, [showOnboarding])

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
    setPendingImage(false)
    retryingRef.current = true
    clearChatError()
    const work = retry === "send" ? sendFromComposer() : handleReload()
    Promise.resolve(work).finally(() => {
      retryingRef.current = false
    })
  }, [chatError, clearChatError, handleReload, sendFromComposer, isGenerating])

  const focusComposer = useCallback(() => {
    document
      .querySelector<HTMLTextAreaElement>(
        'textarea[data-chat-composer]'
      )
      ?.focus()
  }, [])

  const errorView = chatError ? toNormalizedError(chatError) : null
  const errorActionClass =
    "bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring inline-flex h-8 items-center rounded-full px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px]"
  const errorAction =
    chatError?.action === "plans" ? (
      <Link href="/upgrade" className={errorActionClass}>
        See plans
      </Link>
    ) : chatError?.action === "signin" ? (
      <button
        type="button"
        onClick={() => setHasDialogAuth(true)}
        className={errorActionClass}
      >
        Sign in
      </button>
    ) : chatError?.action === "new_chat" ? (
      <Link href="/" className={errorActionClass}>
        New chat
      </Link>
    ) : chatError?.action === "edit" ? (
      <button
        type="button"
        onClick={focusComposer}
        className="text-foreground focus-visible:ring-ring inline-flex min-h-7 items-center rounded-full px-1.5 text-xs font-medium underline underline-offset-4 transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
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
      isUserAuthenticated: isAuthenticated,
      onScrollStateChange: setScrollState,
      error: replyError,
      errorAction: replyError ? errorAction : undefined,
      onRetryError: replyError && chatError?.retry ? retryChat : undefined,
      onDismissError:
        replyError && chatError?.action !== "signin"
          ? clearChatError
          : undefined,
      retryingError: isGenerating || Boolean(chatError?.reconnecting),
    }),
    [
      messages,
      status,
      handleDelete,
      submitEdit,
      handleReload,
      isAuthenticated,
      replyError,
      errorAction,
      chatError?.action,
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
    if (showOnboarding) rememberGreeting(stableGreeting, greetingName)
  }, [showOnboarding, stableGreeting, greetingName])

  // Warm the conversation's chunk (the markdown pipeline: about 147 KB of
  // compressed JS) once the home screen is idle, so the first message renders
  // immediately instead of waiting for a download. On a chat with history the
  // component is already mounted and this is a no-op.
  useEffect(() => {
    const warm = () => {
      void import("./conversation").catch(() => {})
    }
    const idle = window.requestIdleCallback?.bind(window)
    if (idle) {
      const handle = idle(warm, { timeout: 2500 })
      return () => window.cancelIdleCallback?.(handle)
    }
    const timer = window.setTimeout(warm, 1500)
    return () => window.clearTimeout(timer)
  }, [])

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
  const hasSuggestions = preferences.promptSuggestions && showOnboarding
  const suggestions = hasSuggestions ? (
    <Suggestions
      showCreate3D
      value={input}
      onValueChange={handleInputChange}
      onSuggestion={handleSuggestion}
    />
  ) : undefined

  return (
    <CanvasProvider>
      <div className="flex h-full min-h-0 min-w-0 w-full">
        <div
          data-orlon-surface="chat"
          className="@container/main relative isolate flex h-full min-h-0 flex-1 flex-col"
        >
          {showOnboarding && stageGrid && (
            <div aria-hidden className="orlon-chat-stage-backdrop pointer-events-none absolute inset-0 -z-10" />
          )}
      <DialogAuth open={hasDialogAuth} setOpen={setHasDialogAuth} />
      {(imageLibraryOpen || imageLibraryRequested) && (
        <ImageLibrary
          onClose={closeImageLibrary}
          onEdit={(picture) => {
            setImageLibraryOpen(false)
            const url = new URL(window.location.href)
            url.searchParams.delete("images")
            url.searchParams.delete("remix")
            url.searchParams.set("reference", picture.id)
            window.history.replaceState(null, "", url)
          }}
        />
      )}
      {chosenModel?.uncensored && (
        <AdultConfirm
          key={chosenModel.id}
          model={chosenModel}
          onDecline={() => void handleModelChange(MODEL_DEFAULT).catch(() => {})}
        />
      )}

      <div
        className={cn(
          "flex min-h-0 w-full flex-1 flex-col items-center justify-end md:justify-center",
          showOnboarding && "md:pt-[min(7vh,4rem)]"
        )}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {showOnboarding ? (
            <motion.div
              key="onboarding"
              className={cn(
                COMPOSER_WELCOME_LAYOUT,
                "flex-col max-md:px-6 max-md:in-data-[keyboard=open]:invisible"
              )}
              initial={false}
              animate={{ opacity: 1 }}
            >
              <GreetingMascotStage mood={mascotMood}>
                <GreetingReveal
                  key={greetingText}
                  lang={language}
                  as="h1"
                  text={greetingText}
                  delay={32}
                  className={cn(
                    COMPOSER_WELCOME_HEADING,
                    "max-md:mb-0 max-md:max-w-[21rem] max-md:text-[clamp(1.3125rem,5.4vw,1.5rem)]"
                  )}
                />
              </GreetingMascotStage>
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
                    <Link
                      href="/"
                      onClick={() => triggerNewChat({ signedIn: isAuthenticated })}
                      className={EMPTY_PRIMARY}
                    >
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
          className="max-md:shrink-0 max-md:px-3 max-md:in-data-[keyboard=open]:pb-2"
          composer={
            <div ref={composerSurface} className="relative z-(--z-raised) w-full">
              <AnimatePresence initial={false}>
                {sendError && (
                  <motion.div
                    key={chatError?.requestId}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.18 }}
                    className="pointer-events-none absolute inset-x-0 bottom-full z-(--z-nav) mb-2 px-3"
                  >
                    <ErrorNotice
                      error={sendError}
                      onRetry={chatError?.retry ? retryChat : undefined}
                      retrying={
                        isGenerating || Boolean(chatError?.reconnecting)
                      }
                      onDismiss={
                        chatError?.action === "signin"
                          ? undefined
                          : clearChatError
                      }
                      action={errorAction}
                      className={cn("pointer-events-auto mx-auto", COMPOSER_MAX_WIDTH)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
              <ScrollButton
                visible={showScrollButton}
                onClick={() => scrollState?.scrollToBottom()}
              />
              <ChatInput {...chatInputProps} hideSuggestion={Boolean(sendError)} />
            </div>
          }
          suggestions={suggestions}
        />
      </div>

      <ComposerFooter />
      <FeedbackWidget authUserId={user?.id} />
        </div>
        <CanvasPane />
      </div>
    </CanvasProvider>
  )
}
