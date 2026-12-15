import type { Message } from "@ai-sdk/react"

export const OPEN_CONVERSATION_FIND = "orlon:find-in-chat"

export function findMessages(messages: Message[], query: string) {
  const term = query.trim().replace(/\s+/g, " ")
  const pattern = term && new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu")
  return messages.flatMap(({ id, role, content, experimental_attachments }) => {
    if (role !== "user" && !(pattern && role === "assistant")) return []
    const text = (content.trim() || experimental_attachments?.map(file => file.name).join(", ") || "").replace(/\s+/g, " ")
    if (!text) return []
    const hit = pattern ? pattern.exec(text) : null
    if (pattern && !hit) return []
    const index = hit?.index ?? 0
    const match = hit?.[0] ?? ""
    const end = index + match.length
    return [{
      id, role, match,
      before: (index > 45 ? "…" : "") + text.slice(Math.max(0, index - 45), index),
      after: text.slice(end, end + 120) + (text.length > end + 120 ? "…" : ""),
    }]
  })
}
