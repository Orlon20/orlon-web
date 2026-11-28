"use client"

import { readFromIndexedDB, writeToIndexedDBStrict } from "../persist"

const PREFIX = "orlon-conversation:"

/**
 * The local chat id and Orlon's conversation id are different identifiers.
 * Remembering the pair stops the old-history import from creating a second
 * copy of a conversation this app already has.
 */
export async function linkConversation(chatId: string, conversationId: string) {
  if (!chatId || !conversationId) return
  await writeToIndexedDBStrict("sync", {
    id: PREFIX + conversationId,
    chatId,
  })
}

export async function localChatForConversation(conversationId: string) {
  const value = await readFromIndexedDB<{ id: string; chatId: string }>(
    "sync",
    PREFIX + conversationId
  )
  return value && !Array.isArray(value) ? value.chatId : null
}
