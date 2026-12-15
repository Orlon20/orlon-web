import { displayAssistantText } from "@/lib/orlon/chat-annotations"
import type { Message } from "@ai-sdk/react"

export const FIND_IN_CHAT_EVENT = "orlon:find-in-chat"

export function findInChat(messages: Message[], query: string) {
  const term = query.trim().replace(/\s+/g, " ")
  if (!term) return []
  const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu")
  return messages.flatMap((message) => {
    if (message.role !== "user" && message.role !== "assistant") return []
    const text = message.role === "assistant"
      ? displayAssistantText(message.content, message.annotations)
      : message.content
    const normalized = text.replace(/\s+/g, " ").trim()
    const match = pattern.exec(normalized)
    if (!match) return []

    const start = Math.max(0, match.index - 56)
    const endOfMatch = match.index + match[0].length
    const end = Math.min(normalized.length, endOfMatch + 92)
    return [{
      id: message.id,
      role: message.role,
      before: (start ? "…" : "") + normalized.slice(start, match.index),
      match: match[0],
      after: normalized.slice(endOfMatch, end) + (end < normalized.length ? "…" : ""),
    }]
  })
}
