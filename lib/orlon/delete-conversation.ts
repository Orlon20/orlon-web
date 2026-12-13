import { ownerKey } from "@/lib/chat-store/account-vault"
import {
  readFromIndexedDBStrict,
  removeLocalChats,
} from "@/lib/chat-store/persist"
import type { Chats } from "@/lib/chat-store/types"
import { fetchClient } from "@/lib/fetch"
import { orlonTurnOf } from "@/lib/orlon/chat-annotations"
import { MAX_FORGET_IDS } from "@/lib/orlon/sync-limits"
import { createClient } from "@/lib/supabase/client"

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

/** Keep the local messages and identifiers until every remote step is confirmed.
 * Retrying an already removed conversation or sync tombstone is safe. */
export async function deleteStoredChats(
  username: string | null,
  onlyId?: string
) {
  const owner = ownerKey(username)
  const active = await readFromIndexedDBStrict<{ owner: string }>(
    "sync",
    "active-owner"
  )
  if (active && (Array.isArray(active) || active.owner !== owner)) {
    throw new Error("The active account changed.")
  }
  const rows = (await readFromIndexedDBStrict<Chats>("chats")) as Chats[]
  const chats =
    onlyId === undefined ? rows : rows.filter((row) => row.id === onlyId)
  if (chats.length === 0) return []
  const localIds = new Set(chats.map((chat) => chat.id))
  const conversations = new Set<string>()
  const syncIds = new Set(localIds)
  // Imported chats can have a saved link but no annotated assistant message.
  const links = await readFromIndexedDBStrict<{ id: string; chatId?: string }>(
    "sync"
  )
  if (Array.isArray(links)) {
    for (const link of links) {
      if (
        !link.chatId ||
        !localIds.has(link.chatId) ||
        !link.id.startsWith("orlon-conversation:")
      )
        continue
      const id = link.id.slice("orlon-conversation:".length)
      syncIds.add(id)
      if (UUID.test(id)) conversations.add(id)
    }
  }
  for (const id of localIds) {
    const entry = await readFromIndexedDBStrict<{
      messages: { annotations?: unknown }[]
    }>("messages", id)
    if (!entry || Array.isArray(entry)) continue
    for (const message of entry.messages) {
      const conversation = orlonTurnOf(message.annotations)?.conversationId
      if (conversation) {
        // Older sync-only records use non-UUID keys. The pipeline endpoint
        // only stores UUID conversations; the tombstone covers the sync key.
        if (UUID.test(conversation)) conversations.add(conversation)
        syncIds.add(conversation)
      }
    }
  }

  const ids = [...syncIds]
  for (let at = 0; at < ids.length; at += MAX_FORGET_IDS) {
    const batch = ids.slice(at, at + MAX_FORGET_IDS)
    const response = await fetchClient("/api/orlon/sync/forget", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: batch, username }),
    })
    if (!response.ok) throw new Error("Couldn't remove synced chats.")
    const result = await response.json()
    const confirmed =
      username === null
        ? result.guest === true
        : result.forgotten === batch.length
    if (!confirmed) throw new Error("Sync deletion was not confirmed.")
  }
  const pipeline = [...conversations]
  for (let at = 0; at < pipeline.length; at += 4) {
    const responses = await Promise.all(
      pipeline
        .slice(at, at + 4)
        .map((id) =>
          fetchClient(`/api/orlon/conversations/${encodeURIComponent(id)}`, {
            method: "DELETE",
          })
        )
    )
    for (const response of responses) {
      if (!response.ok || (await response.json()).deleted !== true) {
        throw new Error("Conversation deletion was not confirmed.")
      }
    }
  }
  const supabase = createClient()
  const backed = chats.filter((chat) => UUID.test(chat.user_id ?? ""))
  if (supabase && backed.length) {
    const { data, error: authError } = await supabase.auth.getUser()
    const userId = data.user?.id
    if (
      authError ||
      !userId ||
      backed.some((chat) => chat.user_id !== userId)
    ) {
      throw new Error("Sign in to the same account to delete these chats.")
    }
    for (let at = 0; at < backed.length; at += 60) {
      const batch = backed.slice(at, at + 60).map((chat) => chat.id)
      const { error } = await supabase
        .from("chats")
        .delete()
        .eq("user_id", userId)
        .in("id", batch)
      if (error) throw error
      // A policy may decline a delete without returning an error. Existing
      // rows are a failure; rows already absent after a retry are fine.
      const remaining = await supabase
        .from("chats")
        .select("id")
        .eq("user_id", userId)
        .in("id", batch)
      if (remaining.error || remaining.data?.length !== 0)
        throw new Error("Some chats remain in storage.")
    }
  }
  await removeLocalChats([...localIds], owner)
  return [...localIds]
}
