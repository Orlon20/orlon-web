import { createClient } from "@/lib/supabase/client"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import type { Message as MessageAISDK } from "ai"
import {
  readFromIndexedDB,
  readFromIndexedDBStrict,
  writeToIndexedDBStrict,
} from "../persist"
import { onePerId } from "./dedupe"

export interface ExtendedMessageAISDK extends MessageAISDK {
  message_group_id?: string
  model?: string
}

/** A stored timestamp, or undefined when the row predates timestamps. */
function toDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

/** `toISOString` throws on an Invalid Date; fall back to now instead. */
function isoOrNow(value: Date | undefined): string {
  return value && !Number.isNaN(value.getTime())
    ? value.toISOString()
    : new Date().toISOString()
}

export async function getMessagesFromDb(
  chatId: string
): Promise<MessageAISDK[]> {
  // fallback to local cache only
  if (!isSupabaseEnabled) {
    const cached = await getCachedMessages(chatId)
    return cached
  }

  const supabase = createClient()
  if (!supabase) throw new Error("Supabase client unavailable")

  const { data, error } = await supabase
    .from("messages")
    .select(
      "id, content, role, experimental_attachments, created_at, parts, message_group_id, model"
    )
    .eq("chat_id", chatId)
    .order("created_at", { ascending: true })

  // A failed fetch must not look like an empty conversation: callers replace
  // the visible history (and cache it) with what this returns.
  if (error) {
    console.error("Failed to fetch messages:", error)
    throw error
  }
  if (!data) throw new Error("Failed to fetch messages")

  return data.map((message) => ({
    ...message,
    id: String(message.id),
    content: message.content ?? "",
    createdAt: toDate(message.created_at),
    parts: (message?.parts as MessageAISDK["parts"]) || undefined,
    message_group_id: message.message_group_id,
    model: message.model,
  }))
}

export async function getLastMessagesFromDb(
  chatId: string,
  limit: number = 2
): Promise<MessageAISDK[]> {
  if (!isSupabaseEnabled) {
    const cached = await getCachedMessages(chatId)
    return cached.slice(-limit)
  }

  const supabase = createClient()
  if (!supabase) throw new Error("Supabase client unavailable")

  const { data, error } = await supabase
    .from("messages")
    .select(
      "id, content, role, experimental_attachments, created_at, parts, message_group_id, model"
    )
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) {
    console.error("Failed to fetch last messages: ", error)
    throw error
  }
  if (!data) throw new Error("Failed to fetch last messages")

  const ascendingData = [...data].reverse()
  return ascendingData.map((message) => ({
    ...message,
    id: String(message.id),
    content: message.content ?? "",
    createdAt: toDate(message.created_at),
    parts: (message?.parts as MessageAISDK["parts"]) || undefined,
    message_group_id: message.message_group_id,
    model: message.model,
  }))
}

async function insertMessageToDb(
  chatId: string,
  message: ExtendedMessageAISDK
) {
  const supabase = createClient()
  if (!supabase) return

  const { error } = await supabase.from("messages").insert({
    chat_id: chatId,
    role: message.role,
    content: message.content,
    experimental_attachments: message.experimental_attachments,
    created_at: isoOrNow(message.createdAt),
    message_group_id: message.message_group_id || null,
    model: message.model || null,
  })
  if (error) throw error
}

async function insertMessagesToDb(
  chatId: string,
  messages: ExtendedMessageAISDK[]
) {
  const supabase = createClient()
  if (!supabase) return

  const payload = messages.map((message) => ({
    chat_id: chatId,
    role: message.role,
    content: message.content,
    experimental_attachments: message.experimental_attachments,
    created_at: isoOrNow(message.createdAt),
    message_group_id: message.message_group_id || null,
    model: message.model || null,
  }))

  const { error } = await supabase.from("messages").insert(payload)
  if (error) throw error
}

async function deleteMessagesFromDb(chatId: string) {
  const supabase = createClient()
  if (!supabase) return

  const { error } = await supabase
    .from("messages")
    .delete()
    .eq("chat_id", chatId)

  if (error) {
    console.error("Failed to clear messages from database:", error)
    throw error
  }
}

type ChatMessageEntry = {
  id: string
  messages: MessageAISDK[]
}

export async function getCachedMessages(
  chatId: string,
  strict = false
): Promise<MessageAISDK[]> {
  const read = strict ? readFromIndexedDBStrict : readFromIndexedDB
  const entry = await read<ChatMessageEntry>("messages", chatId)

  if (!entry || Array.isArray(entry)) return []

  return (entry.messages || []).sort(
    (a, b) => +new Date(a.createdAt || 0) - +new Date(b.createdAt || 0)
  )
}

export async function cacheMessages(
  chatId: string,
  messages: MessageAISDK[]
): Promise<void> {
  // Strict like every other cache write, but callers invoke this
  // fire-and-forget (the server copy is the source of truth, the cache is
  // not), so swallow the rejection here instead of leaking an unhandled one.
  try {
    await writeToIndexedDBStrict("messages", {
      id: chatId,
      messages: onePerId(messages),
    })
  } catch (error) {
    console.warn("cacheMessages write failed:", error)
  }
}

export async function addMessage(
  chatId: string,
  message: MessageAISDK
): Promise<void> {
  await insertMessageToDb(chatId, message)
  const current = await getCachedMessages(chatId)
  const updated = onePerId([...current, message])

  await writeToIndexedDBStrict("messages", { id: chatId, messages: updated })
}

export async function setMessages(
  chatId: string,
  messages: MessageAISDK[]
): Promise<void> {
  const unique = onePerId(messages)
  await insertMessagesToDb(chatId, unique)
  await writeToIndexedDBStrict("messages", { id: chatId, messages: unique })
}

export async function clearMessagesCache(chatId: string): Promise<void> {
  await writeToIndexedDBStrict("messages", { id: chatId, messages: [] })
}

export async function clearMessagesForChat(chatId: string): Promise<void> {
  await deleteMessagesFromDb(chatId)
  await clearMessagesCache(chatId)
}
