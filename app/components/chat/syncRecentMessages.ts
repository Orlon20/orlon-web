import { getLastMessagesFromDb } from "@/lib/chat-store/messages/api"
import { writeToIndexedDBStrict } from "@/lib/chat-store/persist"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import type { Message as MessageAI } from "ai"

export async function syncRecentMessages(
  chatId: string,
  setMessages: (updater: (prev: MessageAI[]) => MessageAI[]) => void,
  count: number = 2
): Promise<void> {
  // Without a server copy there is nothing to reconcile with: the local
  // cache is this conversation's own, one turn behind, and pairing against
  // it would stamp the previous reply's id onto the new one.
  if (!isSupabaseEnabled) return
  let lastFromDb: MessageAI[]
  try {
    lastFromDb = await getLastMessagesFromDb(chatId, count)
  } catch (error) {
    // A failed reconcile must not stamp ids from a partial read.
    console.error("Failed to sync recent messages:", error)
    return
  }
  if (!lastFromDb || lastFromDb.length === 0) return

  setMessages((prev) => {
    if (!prev || prev.length === 0) return prev

    const updated = [...prev]
    let changed = false

    // Pair from the end; for each DB message (last to first),
    for (let d = lastFromDb.length - 1; d >= 0; d--) {
      const dbMsg = lastFromDb[d]
      const dbRole = dbMsg.role

      for (let i = updated.length - 1; i >= 0; i--) {
        const local = updated[i]
        if (local.role !== dbRole) continue

        if (String(local.id) !== String(dbMsg.id)) {
          updated[i] = {
            ...local,
            id: String(dbMsg.id),
            createdAt: dbMsg.createdAt,
          }
          changed = true
        }
        break
      }
    }

    if (changed) {
      // Strict so a failed cache write is visible, not silently dropped;
      // the in-memory state above still shows the reconciled messages.
      void writeToIndexedDBStrict("messages", {
        id: chatId,
        messages: updated,
      }).catch((error) =>
        console.warn("syncRecentMessages cache write failed:", error)
      )
      return updated
    }

    return prev
  })
}
