"use client"

import { toast } from "@/components/ui/toast"
import { useChatSession } from "@/lib/chat-store/session/provider"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { generateUUID } from "@/lib/utils"
import type { Message as MessageAISDK } from "ai"
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { writeToIndexedDB } from "../persist"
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
 * Older saves could hold two messages with one id (a reconciliation bug);
 * later copies get a fresh id so every message keeps its own identity.
 */
function uniqueIds(list: MessageAISDK[]) {
  const seen = new Set<string>()
  return list.map((m) => {
    if (!seen.has(m.id)) {
      seen.add(m.id)
      return m
    }
    const id = generateUUID()
    seen.add(id)
    return { ...m, id }
  })
}

export function MessagesProvider({ children }: { children: React.ReactNode }) {
  const [messages, setMessages] = useState<MessageAISDK[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const { chatId } = useChatSession()
  const lastChatIdRef = useRef<string | null>(null)
  const shownChatIdRef = useRef<string | null>(null)

  // Clear a previous conversation before the browser paints the next route.
  // The one exception is the first send: null -> the new chat id keeps the
  // optimistic turn that is already on screen.
  useLayoutEffect(() => {
    const previous = shownChatIdRef.current
    shownChatIdRef.current = chatId
    if (previous === chatId) return
    if (previous === null && chatId !== null) return
    setMessages([])
    setIsLoading(chatId !== null)
  }, [chatId])

  useEffect(() => {
    if (chatId === null) {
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
        if (alive && cached.length > 0) setMessages(uniqueIds(cached))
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
      setIsLoading(true)
      // Moving between saved chats never leaves the previous conversation
      // behind for a frame.
      if (previous !== null && previous !== chatId) setMessages([])
      const cached = uniqueIds(await getCachedMessages(chatId))
      if (!alive) return

      setMessages((current) => {
        // A first send changes `/` into `/c/<id>` before its IndexedDB copy
        // exists. The message is already on screen; an empty cache must not
        // blink it away.
        if (previous === null && current.length > 0 && cached.length === 0)
          return current
        return cached
      })

      try {
        // Without a server the cache is the only copy: never overwrite it
        // with what was just read from it (or with an empty list while a
        // new chat is still being saved).
        if (isSupabaseEnabled) {
          const fresh = await getMessagesFromDb(chatId)
          if (!alive) return
          setMessages(fresh)
          cacheMessages(chatId, fresh)
        }
      } catch (error) {
        console.error("Failed to fetch messages:", error)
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
      setMessages(fresh)
    } catch {
      toast({ title: "Failed to refresh messages", status: "error" })
    }
  }

  const cacheAndAddMessage = async (message: MessageAISDK) => {
    if (!chatId) return

    try {
      setMessages((prev) => {
        const updated = [...prev, message]
        writeToIndexedDB("messages", { id: chatId, messages: updated })
        return updated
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
    if (target === chatId) setMessages([])
    await clearMessagesForChat(target)
  }

  const resetMessages = async () => {
    setMessages([])
  }

  return (
    <MessagesContext.Provider
      value={{
        messages,
        isLoading,
        setMessages,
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
