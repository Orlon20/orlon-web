import {
  deleteFromIndexedDB,
  readFromIndexedDB,
  readFromIndexedDBStrict,
  writeToIndexedDBStrict,
} from "@/lib/chat-store/persist"
import type { Chat, Chats } from "@/lib/chat-store/types"
import { cleanChatTitle } from "@/lib/chat-title"
import { createClient } from "@/lib/supabase/client"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { generateUUID } from "@/lib/utils"
import { MODEL_DEFAULT } from "../../config"
import { fetchClient } from "../../fetch"
import {
  API_ROUTE_TOGGLE_CHAT_PIN,
  API_ROUTE_UPDATE_CHAT_MODEL,
} from "../../routes"

export async function getChatsForUserInDb(userId: string): Promise<Chats[]> {
  const supabase = createClient()
  if (!supabase) throw new Error("Supabase client unavailable")

  const { data, error } = await supabase
    .from("chats")
    .select("*")
    .eq("user_id", userId)
    .order("pinned", { ascending: false })
    .order("pinned_at", { ascending: false, nullsFirst: false })
    .order("updated_at", { ascending: false })

  // A failed fetch must not look like "no chats": callers replace the sidebar
  // (and the cache behind it) with whatever this returns.
  if (error) {
    console.error("Failed to fetch chats:", error)
    throw error
  }
  if (!data) throw new Error("Failed to fetch chats")

  return data
}

export async function updateChatTitleInDb(id: string, title: string) {
  const supabase = createClient()
  if (!supabase) return

  const { error } = await supabase
    .from("chats")
    .update({ title, updated_at: new Date().toISOString() })
    .eq("id", id)
  if (error) throw error
}

export async function deleteChatInDb(id: string) {
  const supabase = createClient()
  if (!supabase) return

  const { error } = await supabase.from("chats").delete().eq("id", id)
  if (error) throw error
}

export async function getAllUserChatsInDb(userId: string): Promise<Chats[]> {
  const supabase = createClient()
  if (!supabase) throw new Error("Supabase client unavailable")

  const { data, error } = await supabase
    .from("chats")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })

  if (error) throw error
  if (!data) throw new Error("Failed to fetch chats")
  return data
}

export async function createChatInDb(
  userId: string,
  title: string,
  model: string,
  systemPrompt: string
): Promise<string | null> {
  const supabase = createClient()
  if (!supabase) return null

  const { data, error } = await supabase
    .from("chats")
    .insert({ user_id: userId, title, model, system_prompt: systemPrompt })
    .select("id")
    .single()

  if (error || !data?.id) return null
  return data.id
}

export async function fetchAndCacheChats(userId: string): Promise<Chats[]> {
  if (!isSupabaseEnabled) {
    return await getCachedChats()
  }

  let data: Chats[]
  try {
    data = await getChatsForUserInDb(userId)
  } catch (error) {
    // A failed fetch keeps the last cached sidebar instead of blanking it.
    console.error("Falling back to cached chats:", error)
    return await getCachedChats()
  }

  await writeToIndexedDBStrict("chats", data)

  // Prune cached chats the server no longer has, so a chat deleted in another
  // tab/device (or never confirmed by the server) does not resurrect forever.
  const cached = await getCachedChats()
  const fresh = new Set(data.map((c) => String(c.id)))
  await Promise.all(
    cached
      .filter((c) => !fresh.has(String(c.id)))
      .map(async (c) => {
        await deleteFromIndexedDB("chats", String(c.id))
        await deleteFromIndexedDB("messages", String(c.id)).catch(() => {})
      })
  )

  return data
}

export async function getCachedChats(strict = false): Promise<Chats[]> {
  const read = strict ? readFromIndexedDBStrict : readFromIndexedDB
  const all = await read<Chats>("chats")
  return (all as Chats[]).sort(
    (a, b) => +new Date(b.created_at || "") - +new Date(a.created_at || "")
  )
}

export async function updateChatTitle(
  id: string,
  title: string
): Promise<void> {
  await updateChatTitleInDb(id, title)
  const all = await getCachedChats()
  const updated = (all as Chats[]).map((c) =>
    c.id === id ? { ...c, title } : c
  )
  await writeToIndexedDBStrict("chats", updated)
}

export async function deleteChat(id: string): Promise<void> {
  await deleteChatInDb(id)
  const all = await getCachedChats()
  await writeToIndexedDBStrict(
    "chats",
    (all as Chats[]).filter((c) => c.id !== id)
  )
  // The strict write above only puts the remaining rows; without an explicit
  // delete the removed chat stays in IndexedDB and reappears on reload.
  await deleteFromIndexedDB("chats", id)
  await deleteFromIndexedDB("messages", id).catch(() => {})
}

export async function getChat(chatId: string): Promise<Chat | null> {
  const all = await readFromIndexedDB<Chat>("chats")
  return (all as Chat[]).find((c) => c.id === chatId) || null
}

export async function getUserChats(userId: string): Promise<Chat[]> {
  let data: Chats[]
  try {
    data = await getAllUserChatsInDb(userId)
  } catch (error) {
    console.error("Falling back to cached chats:", error)
    return (await getCachedChats()) as Chat[]
  }
  await writeToIndexedDBStrict("chats", data)
  return data
}

export async function createChat(
  userId: string,
  title: string,
  model: string,
  systemPrompt: string
): Promise<string> {
  const id = await createChatInDb(userId, title, model, systemPrompt)
  const finalId = id ?? generateUUID()

  await writeToIndexedDBStrict("chats", {
    id: finalId,
    title,
    model,
    user_id: userId,
    system_prompt: systemPrompt,
    created_at: new Date().toISOString(),
  })

  return finalId
}

export async function updateChatModel(chatId: string, model: string) {
  try {
    const res = await fetchClient(API_ROUTE_UPDATE_CHAT_MODEL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, model }),
    })
    const responseData = (await res.json().catch(() => ({}))) as {
      error?: string
      [key: string]: unknown
    }

    if (!res.ok) {
      throw new Error(
        responseData.error ||
          `Failed to update chat model: ${res.status} ${res.statusText}`
      )
    }

    const all = await getCachedChats()
    const updated = (all as Chats[]).map((c) =>
      c.id === chatId ? { ...c, model } : c
    )
    await writeToIndexedDBStrict("chats", updated)

    return responseData
  } catch (error) {
    console.error("Error updating chat model:", error)
    throw error
  }
}

/** Moves a chat into a project on this device (null takes it out). */
export async function updateChatProject(
  chatId: string,
  projectId: string | null
) {
  const all = await getCachedChats()
  const updated = (all as Chats[]).map((c) =>
    c.id === chatId ? { ...c, project_id: projectId } : c
  )
  await writeToIndexedDBStrict("chats", updated)
}

/** Takes every chat out of a project (the chats themselves are kept). */
export async function clearProjectFromChats(projectId: string) {
  // Write the full mapped array (not just the affected subset): a subset put
  // races with concurrent cache rewrites, and on reload a chat whose row
  // was rewritten after our read would resurrect in the deleted project.
  const all = await getCachedChats()
  const updated = (all as Chats[]).map((c) =>
    c.project_id === projectId ? { ...c, project_id: null } : c
  )
  await writeToIndexedDBStrict("chats", updated)
}

export async function toggleChatPin(chatId: string, pinned: boolean) {
  try {
    const res = await fetchClient(API_ROUTE_TOGGLE_CHAT_PIN, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, pinned }),
    })
    const responseData = (await res.json().catch(() => ({}))) as {
      error?: string
      [key: string]: unknown
    }
    if (!res.ok) {
      throw new Error(
        responseData.error ||
          `Failed to update pinned: ${res.status} ${res.statusText}`
      )
    }
    const all = await getCachedChats()
    const now = new Date().toISOString()
    const updated = (all as Chats[]).map((c) =>
      c.id === chatId ? { ...c, pinned, pinned_at: pinned ? now : null } : c
    )
    await writeToIndexedDBStrict("chats", updated)
    return responseData
  } catch (error) {
    console.error("Error updating chat pinned:", error)
    throw error
  }
}

export async function createNewChat(
  userId: string,
  title?: string,
  model?: string,
  isAuthenticated?: boolean,
  projectId?: string
): Promise<Chats> {
  // Orlon accounts keep chats on this device and in Orlon's account API. The
  // create-chat route only exists for the Supabase-backed variant, so a local
  // id avoids a full network round trip before the first message.
  if (!isSupabaseEnabled) {
    const now = new Date().toISOString()
    const chat: Chats = {
      id: generateUUID(),
      title: cleanChatTitle(title) || "New Chat",
      model: model || MODEL_DEFAULT,
      user_id: userId,
      created_at: now,
      updated_at: now,
      public: true,
      project_id: projectId ?? null,
      pinned: false,
      pinned_at: null,
    }
    await writeToIndexedDBStrict("chats", chat)
    return chat
  }

  try {
    const payload: {
      userId: string
      title: string
      model: string
      isAuthenticated?: boolean
      projectId?: string
    } = {
      userId,
      // The chat is named after its first message; a long prompt used to
      // exceed the create endpoint's title limit and fail the whole send.
      title: cleanChatTitle(title),
      model: model || MODEL_DEFAULT,
      isAuthenticated,
    }

    if (projectId) {
      payload.projectId = projectId
    }

    const res = await fetchClient("/api/create-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })

    const responseData = (await res.json().catch(() => ({}))) as {
      error?: string
      chat?: {
        id: string
        title: string
        created_at: string
        model: string
        user_id: string
        public: boolean
        updated_at: string
        project_id?: string | null
        pinned?: boolean
        pinned_at?: string | null
      }
      [key: string]: unknown
    }

    if (!res.ok || !responseData.chat) {
      throw new Error(responseData.error || "Failed to create chat")
    }

    const chat: Chats = {
      id: responseData.chat.id,
      title: responseData.chat.title,
      created_at: responseData.chat.created_at,
      model: responseData.chat.model,
      user_id: responseData.chat.user_id,
      public: responseData.chat.public,
      updated_at: responseData.chat.updated_at,
      // Without a backend the project lives on this device only.
      project_id: responseData.chat.project_id || projectId || null,
      pinned: responseData.chat.pinned ?? false,
      pinned_at: responseData.chat.pinned_at ?? null,
    }

    await writeToIndexedDBStrict("chats", chat)
    return chat
  } catch (error) {
    // The conversation shows the reason and keeps the draft; a second copy
    // in the console only makes a recoverable failure look like a crash.
    if (error instanceof Error) throw error
    throw new Error("Couldn't create this chat. Try again.")
  }
}
