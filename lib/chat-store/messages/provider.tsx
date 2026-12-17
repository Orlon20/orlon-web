"use client"

import { toast } from "@/components/ui/toast"
import { useChatSession } from "@/lib/chat-store/session/provider"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import type { Message as MessageAISDK } from "ai"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { writeToIndexedDBStrict } from "../persist"
import {
  cacheMessages,
  clearMessagesForChat,
  getCachedMessages,
  getMessagesFromDb,
  setMessages as saveMessages,
} from "./api"

interface MessagesContextType {
  messages: MessageAISDK[]
  isLoading: boolean
  setMessages: React.Dispatch<React.SetStateAction<MessageAISDK[]>>
  refresh: () => Promise<void>
  saveAllMessages: (messages: MessageAISDK[]) => Promise<void>
  cacheAndAddMessage: (message: MessageAISDK) => Promise<void>
  resetMessages: () => Promise<void>
  deleteMessages: (id?: string) => Promise<void>
}

const MessagesContext = createContext<MessagesContextType | null>(null)

export function useMessages() {
  const context = useContext(MessagesContext)
  if (!context)
    throw new Error("useMessages must be used within MessagesProvider")
  return context
}

/**
 * One entry per id.
 *
 * Older saves can hold the same message twice under one id, because the
 * composer's preview and the SDK's copy were both written. That is the same
 * message, not two, so the later copy (the one that has finished streaming)
 * replaces the earlier one. Renaming the duplicate instead — which this used
 * to do — turned the bug into two permanent messages in the conversation.
 */
function uniqueIds(list: MessageAISDK[]) {
  const byId = new Map<string, MessageAISDK>()
  for (const message of list) byId.set(message.id, message)
  return [...byId.values()]
}

export function MessagesProvider({ children }: { children: React.ReactNode }) {
  const [messages, setMessages] = useState<MessageAISDK[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const { chatId } = useChatSession()
  const lastChatIdRef = useRef<string | null>(null)
  const shownChatIdRef = useRef<string | null>(null)
  // Mirror of `messages` for imperative reads (cache writes): state updaters
  // must stay pure, so callers that need the current list read this instead
  // of computing inside setMessages.
  const messagesRef = useRef<MessageAISDK[]>([])
  const setMessagesAndRef = useCallback<
    React.Dispatch<React.SetStateAction<MessageAISDK[]>>
  >((action) => {
    setMessages((prev) => {
      const next =
        typeof action === "function"
          ? (action as (p: MessageAISDK[]) => MessageAISDK[])(prev)
          : action
      messagesRef.current = next
      return next
    })
  }, [])

  // Clear a previous conversation before the browser paints the next route.
  // The one exception is the first send: null -> the new chat id keeps the
  // optimistic turn that is already on screen.
  useLayoutEffect(() => {
    const previous = shownChatIdRef.current
    shownChatIdRef.current = chatId
    if (previous === chatId) return
    if (previous === null && chatId !== null) return
    messagesRef.current = []
    setMessages([])
    setIsLoading(chatId !== null)
  }, [chatId])

  useEffect(() => {
    if (chatId === null) {
      messagesRef.current = []
      setMessages([])
      setIsLoading(false)
    }
  }, [chatId])

  // A first visit can open a restored chat before the old-history import has
  // finished writing it. The import announces itself; show those messages
  // without making the person reopen the chat.
  // Account switches hide the live history before the next account's chats
  // load. Never leave the previous person's messages on screen.
  useEffect(() => {
    const reset = () => {
      messagesRef.current = []
      setMessages([])
      setIsLoading(false)
    }
    window.addEventListener("orlon:chats-reset", reset)
    return () => window.removeEventListener("orlon:chats-reset", reset)
  }, [])

  useEffect(() => {
    if (!chatId) return
    let alive = true
    const restored = (event: Event) => {
      const ids = (event as CustomEvent<{ ids?: unknown }>).detail?.ids
      if (Array.isArray(ids) && ids.length > 0 && !ids.includes(chatId)) return
      void getCachedMessages(chatId).then((cached) => {
        if (!alive || cached.length === 0) return
        const next = uniqueIds([...messagesRef.current, ...cached]).sort(
          (a, b) => +new Date(a.createdAt || 0) - +new Date(b.createdAt || 0)
        )
        messagesRef.current = next
        setMessages(next)
      })
    }
    window.addEventListener("orlon:legacy-chats-imported", restored)
    return () => {
      alive = false
      window.removeEventListener("orlon:legacy-chats-imported", restored)
    }
  }, [chatId])

  useEffect(() => {
    if (!chatId) return

    const previous = lastChatIdRef.current
    lastChatIdRef.current = chatId
    let alive = true

    const load = async () => {
      try {
        setIsLoading(true)
        // Moving between saved chats never leaves the previous conversation
        // behind for a frame.
        if (previous !== null && previous !== chatId) {
          messagesRef.current = []
          setMessages([])
        }
        const cached = uniqueIds(await getCachedMessages(chatId))
        if (!alive) return

        // A first send changes `/` into `/c/<id>` before its IndexedDB copy
        // exists. The message is already on screen; an empty cache must not
        // blink it away.
        if (previous === null && messagesRef.current.length > 0 && cached.length === 0) {
          // keep current
        } else {
          messagesRef.current = cached
          setMessages(cached)
        }

        // Without a server the cache is the only copy: never overwrite it
        // with what was just read from it (or with an empty list while a
        // new chat is still being saved).
        if (isSupabaseEnabled) {
          const fresh = await getMessagesFromDb(chatId)
          if (!alive) return
          // Merge instead of replacing: a send that landed while this fetch
          // was in flight is not in the server copy yet, and replacing would
          // drop it from view (and then from the cache). Order by createdAt
          // (as getCachedMessages does) so an older server message never
          // renders after a newer optimistic local one.
          const byId = new Map(messagesRef.current.map((m) => [m.id, m]))
          for (const m of fresh) byId.set(m.id, m)
          const merged = [...byId.values()].sort(
            (a, b) => +new Date(a.createdAt || 0) - +new Date(b.createdAt || 0)
          )
          const next =
            merged.length > 0 || messagesRef.current.length === 0
              ? merged
              : messagesRef.current
          messagesRef.current = next
          setMessages(next)
          if (fresh.length > 0) cacheMessages(chatId, fresh)
        }
      } catch (error) {
        // Keep whatever is already on screen (the cache copy is the last
        // good one); a failed fetch must not blank the conversation.
        console.error("Failed to load messages:", error)
      } finally {
        if (alive) setIsLoading(false)
      }
    }

    load()
    return () => {
      alive = false
    }
  }, [chatId])

  const refresh = async () => {
    if (!chatId) return

    try {
      const fresh = await getMessagesFromDb(chatId)
      messagesRef.current = fresh
      setMessages(fresh)
    } catch {
      toast({ title: "Failed to refresh messages", status: "error" })
    }
  }

  const cacheAndAddMessage = async (message: MessageAISDK) => {
    if (!chatId) return

    // Adding a message that is already here is a no-op: the composer shows its
    // own preview of the sent turn while the SDK creates the real one, and both
    // paths can reach this within the same frame. A changed one (a streamed
    // reply) is replaced in place. The write runs outside the state updater
    // (updaters must be pure) and is strict, so a quota failure is surfaced
    // instead of silently losing the turn on reload.
    const prev = messagesRef.current
    const at = prev.findIndex((m) => m.id === message.id)
    let updated: MessageAISDK[] | null = null
    if (at >= 0) {
      if (prev[at] === message) return
      updated = prev.slice()
      updated[at] = message
    } else {
      updated = [...prev, message]
    }
    if (!updated) return
    setMessagesAndRef(updated)

    try {
      await writeToIndexedDBStrict("messages", {
        id: chatId,
        messages: updated,
      })
    } catch {
      toast({ title: "Failed to save message", status: "error" })
    }
  }

  const saveAllMessages = async (newMessages: MessageAISDK[]) => {
    // @todo: manage the case where the chatId is null (first time the user opens the chat)
    if (!chatId) return

    try {
      await saveMessages(chatId, newMessages)
      messagesRef.current = newMessages
      setMessages(newMessages)
    } catch {
      toast({ title: "Failed to save messages", status: "error" })
    }
  }

  // Deletes the given chat's messages (the open chat's when none is given).
  // Deleting another chat from the sidebar never touches the open one.
  const deleteMessages = async (id?: string) => {
    const target = id ?? chatId
    if (!target) return
    if (target === chatId) {
      messagesRef.current = []
      setMessages([])
    }
    await clearMessagesForChat(target)
  }

  const resetMessages = async () => {
    messagesRef.current = []
    setMessages([])
  }

  // Never leak a previous chat's messages onto `/` before `useLayoutEffect` runs.
  const visibleMessages = chatId === null ? [] : messages
  const visibleLoading = chatId === null ? false : isLoading

  return (
    <MessagesContext.Provider
      value={{
        messages: visibleMessages,
        isLoading: visibleLoading,
        setMessages: setMessagesAndRef,
        refresh,
        saveAllMessages,
        cacheAndAddMessage,
        resetMessages,
        deleteMessages,
      }}
    >
      {children}
    </MessagesContext.Provider>
  )
}
