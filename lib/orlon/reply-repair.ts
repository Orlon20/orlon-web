/**
 * Mend replies that were saved on this device shorter than they finished.
 *
 * An earlier bug saved the rendered snapshot of a reply when its stream
 * settled, which could be one throttled update behind: the end of the answer
 * and Orlon's final copy were missing after a refresh. Orlon's own copy of the
 * conversation was always complete, so when the account's conversations are
 * read, a local reply that is shorter than Orlon's copy of the same message
 * gets Orlon's text as its final content.
 *
 * Only ever lengthens: a local reply that is as long or longer (an image block
 * added on this device, a stopped answer) is left exactly as it is.
 */
import { ORLON_ANNOTATION, orlonTurnOf } from "./chat-annotations"

type LocalMessage = {
  id: string
  role: string
  content: string
  annotations?: unknown[]
}

type ServerMessage = { id: string; role: string; content: string }

/** What the chat shows for a reply: Orlon's final copy, or what streamed. */
export function shownText(message: LocalMessage): string {
  const turn = orlonTurnOf(message.annotations)
  if (turn?.content != null) return turn.content
  if (turn?.cutAt != null) return message.content.slice(turn.cutAt).trimStart()
  return message.content
}

// A few characters of difference are whitespace and normalisation, not loss.
const MEANINGFUL = 24

export function repairedReplies<T extends LocalMessage>(
  local: T[],
  server: ServerMessage[]
): T[] | null {
  const byId = new Map(
    server.filter((m) => m.role === "assistant").map((m) => [m.id, m])
  )
  if (byId.size === 0) return null
  let changed = false
  const next = local.map((message) => {
    if (message.role !== "assistant") return message
    const turn = orlonTurnOf(message.annotations)
    const saved = turn?.messageId ? byId.get(turn.messageId) : undefined
    if (!saved) return message
    if (saved.content.length - shownText(message).length < MEANINGFUL)
      return message
    changed = true
    return {
      ...message,
      annotations: [
        ...(message.annotations ?? []),
        {
          type: ORLON_ANNOTATION.done,
          ...(turn?.conversationId ? { conversationId: turn.conversationId } : {}),
          messageId: saved.id,
          searched: turn?.searched === true,
          content: saved.content,
        },
      ],
    }
  })
  return changed ? next : null
}
