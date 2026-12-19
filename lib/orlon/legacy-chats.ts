/**
 * Old-interface chat import.
 *
 * Chats used to live only in the website worker. The account API's sync
 * endpoint still knows them, so the app pulls that history once and copies
 * it into this device's local store. Everything here is validation: the
 * import never trusts a title, role, date or id it cannot check.
 */

export type LegacyChatMessage = {
  id: string
  role: "user" | "assistant"
  content: string
  createdAt: string
  annotations?: Array<Record<string, unknown>>
}

export type LegacyProject = {
  id: string
  name: string
  instructions: string
}

export type LegacyChat = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  model: string
  pinned: boolean
  project: LegacyProject | null
  messages: LegacyChatMessage[]
}

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  !!value && typeof value === "object" && !Array.isArray(value)

const text = (value: unknown, limit: number) =>
  typeof value === "string" ? value.trim().slice(0, limit) : ""

const MESSAGE_CONTENT_LIMIT = 200_000

/** Saved sources as the annotation the chat already reads, or nothing. */
function sourcesOf(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return []
  const sources = value
    .filter(isObject)
    .map((source) => ({
      url: text(source.url, 2_000),
      title: text(source.title, 300),
    }))
    .filter((source) => /^https?:\/\//i.test(source.url))
    .slice(0, 20)
  return sources.length ? [{ type: "orlon-sources", sources }] : []
}

const idOf = (value: unknown) =>
  typeof value === "string" && /^[A-Za-z0-9._:-]{3,120}$/.test(value)
    ? value
    : ""

const dateOf = (value: unknown): string | null => {
  const raw =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Date.parse(value)
        : NaN
  // Sync records sometimes carry epoch seconds, not milliseconds. Values
  // below 1e12 can only be seconds, so normalize before making a date.
  const parsed = Number.isFinite(raw) && raw > 0 && raw < 1e12 ? raw * 1000 : raw
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  const date = new Date(parsed)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

const roleOf = (value: unknown): "user" | "assistant" | null => {
  const role = typeof value === "string" ? value.toLowerCase() : ""
  return role === "user" ? "user" : role === "assistant" ? "assistant" : null
}

const titleFrom = (data: Json, messages: LegacyChatMessage[]) => {
  const saved = text(data.title, 200)
  if (saved) return saved
  const first = messages.find((message) => message.role === "user")
  return first ? first.content.replace(/\s+/g, " ").slice(0, 70) : "Chat"
}

function messageList(data: Json): unknown[] {
  const messages = Array.isArray(data.messages) ? data.messages : []
  const transcript = Array.isArray(data.transcript) ? data.transcript : []
  return messages.length >= transcript.length ? messages : transcript
}

/**
 * One message from the old site or phone sync. The old site saves upper-case
 * roles; the phone sync saves lower-case ones. Both are accepted, and
 * SYSTEM_EVENT rows are dropped because they are not conversation turns.
 */
function messageOf(
  value: unknown,
  conversationId: string,
  index: number,
  fallback: string
): LegacyChatMessage | null {
  if (!isObject(value)) return null
  const role = roleOf(value.role)
  if (!role) return null
  // The same ceiling the live stream keeps for a final reply: a long research
  // report restored on another device must not come back shorter than it was.
  const content = text(value.content, MESSAGE_CONTENT_LIMIT)
  if (!content) return null

  const metadata = isObject(value.metadata) ? value.metadata : {}
  const model3d = isObject(metadata.model3d) ? metadata.model3d : null
  const model3dId =
    model3d && typeof model3d.id === "string" && /^[a-z0-9_-]{4,64}$/i.test(model3d.id.trim())
      ? model3d.id.trim()
      : null
  const messageId =
    idOf(value.id) || `legacy-${conversationId.slice(0, 80)}-${index}`
  const createdAt =
    dateOf(value.createdAt) ||
    dateOf(value.created_at) ||
    dateOf(value.timestamp) ||
    new Date(Date.parse(fallback) - (200 - index) * 1000).toISOString()

  return {
    id: messageId,
    role,
    content,
    createdAt,
    ...(role === "assistant"
      ? {
          annotations: [
            {
              type: "orlon-turn",
              conversationId,
              messageId: idOf(metadata.message_id) || undefined,
              searched: metadata.web_search === true,
              research: metadata.agent_mode === true,
              sources: [],
              steps: [],
            },
            // The reply's citations point at these; without them a restored
            // answer shows numbers that lead nowhere.
            ...sourcesOf(metadata.sources),
            ...(model3dId
              ? [
                  {
                    type: "orlon-generated-model3d",
                    id: model3dId,
                    name:
                      typeof model3d?.name === "string" && model3d.name.trim()
                        ? model3d.name.trim().slice(0, 80)
                        : "3D Model",
                    ...(typeof model3d?.parts === "number" && Number.isFinite(model3d.parts)
                      ? { partCount: Math.round(model3d.parts) }
                      : {}),
                  },
                ]
              : []),
          ],
        }
      : {}),
  }
}

/**
 * A sync change carries either `data` as JSON or as an object. Deleted
 * changes and AGI-area chats are ignored: the app only brings over saved
 * chat turns.
 */
export function normalizeLegacyChange(value: unknown): LegacyChat | null {
  if (!isObject(value) || value.deleted === true) return null
  let data = value.data
  if (typeof data === "string") {
    try {
      data = JSON.parse(data)
    } catch {
      return null
    }
  }
  if (!isObject(data)) return null

  const workspace = text(data._orlon_workspace, 20)
  if (workspace && workspace !== "chat") return null

  const id = idOf(data.id) || idOf(value.id)
  if (!id) return null

  const updatedAt =
    dateOf(value.updated) ||
    dateOf(data.updated_at) ||
    dateOf(data.updated) ||
    new Date().toISOString()
  const rawMessages = messageList(data)
  const messages = rawMessages
    .slice(-200)
    .map((message, index) => messageOf(message, id, index, updatedAt))
    .filter(Boolean) as LegacyChatMessage[]
  if (messages.length === 0) return null

  const createdAt =
    dateOf(data.created_at) ||
    dateOf(data.createdAt) ||
    dateOf(messages[0]?.createdAt) ||
    updatedAt
  const metadataModel = rawMessages
    .map((message) =>
      isObject(message) && isObject(message.metadata)
        ? text(message.metadata.model, 140)
        : ""
    )
    .find(Boolean)

  const rawProject = isObject(data.project) ? data.project : null
  const project =
    rawProject && text(rawProject.id, 80) && text(rawProject.name, 80)
      ? {
          id: text(rawProject.id, 80),
          name: text(rawProject.name, 80),
          instructions: text(rawProject.instructions, 4000),
        }
      : null

  return {
    id,
    title: titleFrom(data, messages),
    createdAt,
    updatedAt,
    model: text(data.model, 140) || metadataModel || "martllm:z-ai/glm-5.3-flash",
    pinned: data.pinned === true,
    project,
    messages,
  }
}

/** Deduplicate by conversation id, keeping the newest copy. */
export function normalizeLegacyChanges(values: unknown): LegacyChat[] {
  if (!Array.isArray(values)) return []
  const newest = new Map<string, LegacyChat>()
  for (const value of values) {
    const chat = normalizeLegacyChange(value)
    if (!chat) continue
    const previous = newest.get(chat.id)
    if (
      !previous ||
      Date.parse(chat.updatedAt) >= Date.parse(previous.updatedAt)
    ) {
      newest.set(chat.id, chat)
    }
  }
  return [...newest.values()].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  )
}

/**
 * The old website's own conversation shape. Used when the API had nothing
 * for this account (for example, it had not run the old sync yet).
 */
export function legacyFromOldSite(
  conversation: unknown,
  messages: unknown
): LegacyChat | null {
  if (!isObject(conversation)) return null
  const id = idOf(conversation.id)
  if (!id || !Array.isArray(messages)) return null
  return normalizeLegacyChange({
    id,
    updated: Date.parse(String(conversation.updated_at || "")) || Date.now(),
    data: {
      id,
      title: conversation.title,
      created_at: conversation.created_at,
      updated_at: conversation.updated_at,
      pinned: conversation.pinned === true,
      project: conversation.project,
      _orlon_workspace: "chat",
      messages: messages
        .filter((message) => {
          if (!isObject(message)) return false
          const role = roleOf(message.role)
          return role === "user" || role === "assistant"
        })
        .map((message) => {
          if (!isObject(message)) return message
          return {
            id: message.id,
            role: message.role,
            content: message.content,
            timestamp: message.timestamp,
            metadata: message.metadata,
          }
        }),
    },
  })
}
