"use client"

import { toast } from "@/components/ui/toast"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { pullLegacyChats } from "@/lib/orlon/legacy-chat-import"
import { deleteStoredChats } from "@/lib/orlon/delete-conversation"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { MODEL_DEFAULT, SYSTEM_PROMPT_DEFAULT } from "../../config"
import {
  ensureLocalOwner,
  GUEST_OWNER,
  ownerKey,
  switchLocalOwner,
} from "../account-vault"
import { clearGuestChatId } from "../new-chat"
import type { Chats } from "../types"
import {
  createNewChat as createNewChatFromDb,
  fetchAndCacheChats,
  getCachedChats,
  updateChatModel as updateChatModelFromDb,
  updateChatTitle,
} from "./api"

interface ChatsContextType {
  chats: Chats[]
  refresh: () => Promise<void>
  isLoading: boolean
  updateTitle: (id: string, title: string) => Promise<void>
  deleteChat: (
    id: string,
    currentChatId?: string,
    redirect?: () => void
  ) => Promise<void>
  setChats: React.Dispatch<React.SetStateAction<Chats[]>>
  createNewChat: (
    userId: string,
    title?: string,
    model?: string,
    isAuthenticated?: boolean,
    systemPrompt?: string,
    projectId?: string
  ) => Promise<Chats | undefined>
  resetChats: () => Promise<void>
  deleteAllChats: () => Promise<number>
  getChatById: (id: string) => Chats | undefined
  updateChatModel: (id: string, model: string) => Promise<void>
  bumpChat: (id: string) => Promise<void>
  togglePinned: (id: string, pinned: boolean) => Promise<void>
  pinnedChats: Chats[]
  /** Moves a chat into a project (null takes it out). */
  setChatProject: (id: string, projectId: string | null) => Promise<void>
  /** Takes every chat out of a project, keeping the chats. */
  releaseProject: (projectId: string) => Promise<void>
}
const ChatsContext = createContext<ChatsContextType | null>(null)

export function useChats() {
  const context = useContext(ChatsContext)
  if (!context) throw new Error("useChats must be used within ChatsProvider")
  return context
}

export function ChatsProvider({
  userId,
  children,
}: {
  userId?: string
  children: React.ReactNode
}) {
  const [isLoading, setIsLoading] = useState(true)
  const [chats, setChats] = useState<Chats[]>([])
  const { account } = useOrlonAccount()
  const signedInName =
    account.state === "signedIn" ? account.user.username : null
  const owner =
    account.state === "signedIn"
      ? ownerKey(account.user.username)
      : account.state === "signedOut"
        ? GUEST_OWNER
        : null
  const importedFor = useRef<string | null>(null)
  const ownerErrorShown = useRef(false)
  const channelRef = useRef<BroadcastChannel | null>(null)
  const signalKey = userId ? `orlon:chats:${owner ?? userId}` : null

  const refreshGenerationRef = useRef(0)

  const refresh = useCallback(async () => {
    if (!userId) return
    const generation = ++refreshGenerationRef.current
    try {
      const fresh = await fetchAndCacheChats(userId)
      // A newer refresh (or an account switch) started meanwhile: let it win.
      if (refreshGenerationRef.current === generation) setChats(fresh)
    } catch (error) {
      console.error("Failed to refresh chats:", error)
    }
  }, [userId])

  /**
   * Let the same account's other tabs know the sidebar changed. The event
   * carries no data: each tab re-reads its own store, so a slow write never
   * publishes a half-finished list. BroadcastChannel is the fast path;
   * localStorage is the fallback for browsers without it.
   */
  const notifyChanged = useCallback(() => {
    if (!signalKey || typeof window === "undefined") return
    try {
      channelRef.current?.postMessage("changed")
    } catch {
      // The channel closed between tabs; storage still carries the signal.
    }
    try {
      localStorage.setItem(signalKey, String(Date.now()))
    } catch {
      // Private mode with storage disabled: same-tab state is still correct.
    }
  }, [signalKey])

  useEffect(() => {
    if (!signalKey) return
    let timer: number | null = null
    const schedule = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = null
        void refresh()
      }, 120)
    }

    let channel: BroadcastChannel | null = null
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(signalKey)
        channel.onmessage = schedule
      }
    } catch {
      channel = null
    }
    channelRef.current = channel

    const onStorage = (event: StorageEvent) => {
      if (event.key === signalKey && event.newValue) schedule()
    }
    window.addEventListener("storage", onStorage)

    return () => {
      if (timer !== null) window.clearTimeout(timer)
      channel?.close()
      if (channelRef.current === channel) channelRef.current = null
      window.removeEventListener("storage", onStorage)
    }
  }, [refresh, signalKey])

  useEffect(() => {
    if (!userId) return
    if (account.state === "unsure" || account.state === "pending") return

    let alive = true
    if (account.state === "signedOut") {
      importedFor.current = null
      const clearForGuest = async () => {
        setIsLoading(true)
        try {
          await switchLocalOwner(GUEST_OWNER)
        } catch {
          /* ignore */
        }
        if (alive) {
          setChats([])
          setIsLoading(false)
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("orlon:chats-reset"))
          }
        }
      }
      void clearForGuest()
      return () => {
        alive = false
      }
    }

    clearGuestChatId()
    const load = async () => {
      setIsLoading(true)

      // Account data is kept in its own vault. Switching accounts never
      // deletes the previous person's unsynchronized chats, and a failed
      // switch shows an empty store rather than the wrong person's history.
      if (owner) {
        try {
          await ensureLocalOwner(owner)
          const moved = await switchLocalOwner(owner)
          if (moved.switched && alive) {
            window.dispatchEvent(new Event("orlon:chats-reset"))
          }
        } catch {
          if (alive) {
            setChats([])
            window.dispatchEvent(new Event("orlon:chats-reset"))
            if (!ownerErrorShown.current) {
              ownerErrorShown.current = true
              toast({
                title: "Couldn't switch local chat history safely.",
                description:
                  "Your previous chats are still on this device. Reload to try again.",
                status: "error",
              })
            }
          }
          if (alive) setIsLoading(false)
          return
        }
      }

      const cached = await getCachedChats()
      if (!alive) return
      setChats(cached)
      // Local history is real content. Show it now and revalidate quietly;
      // an empty cache waits for the account so "No chats yet" cannot flash.
      if (cached.length > 0) setIsLoading(false)

      try {
        const freshChats = await fetchAndCacheChats(userId)
        let fresh = freshChats

        // The old website kept its own copy. Bring those conversations across
        // before a first-time account is called empty, then let the normal
        // local store take over.
        if (signedInName && importedFor.current !== signedInName) {
          importedFor.current = signedInName
          try {
            const result = await pullLegacyChats()
            if (result.chats > 0) fresh = await getCachedChats()
          } catch {
            // Import is an enhancement; the app keeps working with local history.
          }
        }

        // fetchAndCacheChats already falls back to the cache on failure, so
        // `fresh` is never an error-shaped empty list; a genuinely empty
        // server list only replaces the cache-copied rows after a successful
        // fetch, which the initial `setChats(cached)` above already covers.
        if (alive) setChats(fresh)
      } catch (error) {
        console.error("Failed to load chats:", error)
      } finally {
        if (alive) setIsLoading(false)
      }
    }

    void load()
    return () => {
      alive = false
    }
  }, [owner, signedInName, userId, account.state])

  const updateTitle = async (id: string, title: string) => {
    let previousState: Chats[] | null = null
    setChats((prev) => {
      previousState = prev
      const updatedChatWithNewTitle = prev.map((c) =>
        c.id === id ? { ...c, title, updated_at: new Date().toISOString() } : c
      )
      return updatedChatWithNewTitle.sort(
        (a, b) => +new Date(b.updated_at || "") - +new Date(a.updated_at || "")
      )
    })
    try {
      await updateChatTitle(id, title)
      notifyChanged()
    } catch {
      if (previousState) setChats(previousState)
      toast({ title: "Failed to update title", status: "error" })
    }
  }

  const removeChats = async (id?: string) => {
    if (!owner || isLoading) throw new Error("Chat history is not ready.")
    const deleted = new Set(await deleteStoredChats(signedInName, id))
    ++refreshGenerationRef.current
    setChats((prev) => prev.filter((chat) => !deleted.has(chat.id)))
    if (!signedInName) clearGuestChatId(deleted)
    notifyChanged()
    return deleted.size
  }

  const deleteChat = async (
    id: string,
    currentChatId?: string,
    redirect?: () => void
  ) => {
    try {
      await removeChats(id)
      if (id === currentChatId && redirect) redirect()
    } catch {
      toast({ title: "Couldn't delete this chat. Try again.", status: "error" })
    }
  }

  const createNewChat = async (
    userId: string,
    title?: string,
    model?: string,
    isAuthenticated?: boolean,
    systemPrompt?: string,
    projectId?: string
  ) => {
    if (!userId) return

    const optimisticId = `optimistic-${Date.now().toString()}`
    const optimisticChat = {
      id: optimisticId,
      title: title || "New Chat",
      created_at: new Date().toISOString(),
      model: model || MODEL_DEFAULT,
      system_prompt: systemPrompt || SYSTEM_PROMPT_DEFAULT,
      user_id: userId,
      public: true,
      updated_at: new Date().toISOString(),
      project_id: null,
      pinned: false,
      pinned_at: null,
    }
    setChats((prev) => [optimisticChat, ...prev])

    try {
      const newChat = await createNewChatFromDb(
        userId,
        title,
        model,
        isAuthenticated,
        projectId
      )

      setChats((prev) => [
        newChat,
        ...prev.filter((c) => c.id !== optimisticId),
      ])
      notifyChanged()

      return newChat
    } catch (error) {
      // Remove only the optimistic row: resetting to the pre-call list would
      // drop chats created (or restored) while the request was in flight.
      setChats((prev) => prev.filter((c) => c.id !== optimisticId))
      // The chat composer shows the real reason in the conversation and
      // keeps the draft, so the failure stays recoverable.
      throw error
    }
  }

  const resetChats = async () => {
    setChats([])
  }

  const getChatById = (id: string) => {
    const chat = chats.find((c) => c.id === id)
    return chat
  }

  const updateChatModel = async (id: string, model: string) => {
    let previousModel: string | null | undefined
    setChats((prev) => {
      previousModel = prev.find((c) => c.id === id)?.model
      return prev.map((c) => (c.id === id ? { ...c, model } : c))
    })
    try {
      await updateChatModelFromDb(id, model)
      notifyChanged()
    } catch {
      if (previousModel !== undefined) {
        const rollback = previousModel
        setChats((prev) =>
          prev.map((c) => (c.id === id ? { ...c, model: rollback } : c))
        )
      }
      toast({ title: "Failed to update model", status: "error" })
    }
  }

  const bumpChat = async (id: string) => {
    setChats((prev) => {
      const updatedChatWithNewUpdatedAt = prev.map((c) =>
        c.id === id ? { ...c, updated_at: new Date().toISOString() } : c
      )
      return updatedChatWithNewUpdatedAt.sort(
        (a, b) => +new Date(b.updated_at || "") - +new Date(a.updated_at || "")
      )
    })
  }

  const togglePinned = async (id: string, pinned: boolean) => {
    const now = new Date().toISOString()
    let previousPin: { pinned: boolean; pinned_at: string | null } | undefined
    setChats((prev) => {
      const target = prev.find((c) => c.id === id)
      if (target)
        previousPin = { pinned: target.pinned, pinned_at: target.pinned_at }
      const updated = prev.map((chat) =>
        chat.id === id
          ? { ...chat, pinned, pinned_at: pinned ? now : null }
          : chat
      )
      return updated.sort((a, b) => {
        const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
        const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
        return bTime - aTime
      })
    })
    try {
      const { toggleChatPin } = await import("./api")
      await toggleChatPin(id, pinned)
      notifyChanged()
    } catch {
      const restore = previousPin
      if (restore) {
        setChats((prev) =>
          prev.map((c) =>
            c.id === id
              ? { ...c, pinned: restore.pinned, pinned_at: restore.pinned_at }
              : c
          )
        )
      }
      toast({
        title: "Failed to update pin",
        status: "error",
      })
    }
  }

  const setChatProject = async (id: string, projectId: string | null) => {
    let previousProject: string | null | undefined
    setChats((all) => {
      previousProject = all.find((c) => c.id === id)?.project_id ?? null
      return all.map((c) => (c.id === id ? { ...c, project_id: projectId } : c))
    })
    try {
      const { updateChatProject } = await import("./api")
      await updateChatProject(id, projectId)
      notifyChanged()
    } catch {
      const rollback = previousProject ?? null
      setChats((all) =>
        all.map((c) => (c.id === id ? { ...c, project_id: rollback } : c))
      )
      toast({ title: "Couldn't move that chat", status: "error" })
      throw new Error("move failed")
    }
  }

  const releaseProject = async (projectId: string) => {
    const released = new Set<string>()
    setChats((all) =>
      all.map((c) => {
        if (c.project_id === projectId) released.add(c.id)
        return c.project_id === projectId ? { ...c, project_id: null } : c
      })
    )
    try {
      const { clearProjectFromChats } = await import("./api")
      await clearProjectFromChats(projectId)
      notifyChanged()
    } catch (error) {
      console.error("Failed to release project chats:", error)
      setChats((all) =>
        all.map((c) => (released.has(c.id) ? { ...c, project_id: projectId } : c))
      )
      toast({ title: "Couldn't release those chats", status: "error" })
      throw error
    }
  }

  const pinnedChats = useMemo(
    () =>
      chats
        .filter((c) => c.pinned && !c.project_id)
        .slice()
        .sort((a, b) => {
          const at = a.pinned_at ? +new Date(a.pinned_at) : 0
          const bt = b.pinned_at ? +new Date(b.pinned_at) : 0
          return bt - at
        }),
    [chats]
  )

  return (
    <ChatsContext.Provider
      value={{
        chats,
        refresh,
        updateTitle,
        deleteChat,
        deleteAllChats: () => removeChats(),
        setChats,
        createNewChat,
        resetChats,
        getChatById,
        updateChatModel,
        bumpChat,
        isLoading,
        togglePinned,
        pinnedChats,
        setChatProject,
        releaseProject,
      }}
    >
      {children}
    </ChatsContext.Provider>
  )
}
