import type { Message } from "@ai-sdk/react"
import { displayAssistantText } from "@/lib/orlon/chat-annotations"

export const OPEN_CONVERSATION_FIND = "orlon:find-in-chat"

const normalize = (text: string) => text.trim().replace(/\s+/g, " ")

export function findMessages(messages: Message[], query: string) {
  const term = normalize(query)
  const pattern = term && new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu")
  return messages.flatMap(({ id, role, content, annotations, experimental_attachments }) => {
    if (role !== "user" && !(pattern && role === "assistant")) return []
    let text = normalize(role === "assistant" ? displayAssistantText(content, annotations) : content)
    let source: "message" | "attachment" = "message"
    if (!text || (pattern && !pattern.test(text))) {
      // Search each filename independently so a query can't match across files.
      const names = experimental_attachments?.map(({ name }) => normalize(name ?? "")).filter(Boolean) ?? []
      text = pattern ? names.find((name) => pattern.test(name)) ?? "" : names.join(", ")
      source = "attachment"
    }
    if (!text) return []
    const hit = pattern ? pattern.exec(text) : null
    const index = hit?.index ?? 0
    const match = hit?.[0] ?? ""
    const end = index + match.length
    return [{
      id, role, source, match,
      before: (index > 45 ? "…" : "") + text.slice(Math.max(0, index - 45), index),
      after: text.slice(end, end + 120) + (text.length > end + 120 ? "…" : ""),
    }]
  })
}
