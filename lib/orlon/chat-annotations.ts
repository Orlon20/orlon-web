/**
 * What Orlon's chat pipeline attaches to a reply (as AI SDK message
 * annotations), with validators, so the app never trusts the shape blindly.
 */
import { publicActivity, type PublicActivity } from "./chat-activity"

export const ORLON_ANNOTATION = {
  turn: "orlon-turn",
  activity: "orlon-activity",
  sources: "orlon-sources",
  done: "orlon-done",
  /** The first answer was thin and is being redone more thoroughly. */
  escalate: "orlon-escalate",
  /** The model stopped at its output limit; the answer is incomplete. */
  truncated: "orlon-truncated",
  /** The turn needed current information, but this model cannot search. */
  noSearch: "orlon-no-search",
  /** The person stopped this reply before it finished. */
  stopped: "orlon-stopped",
} as const

export type OrlonSource = {
  url: string
  title: string
  site?: string
  snippet?: string
  published?: string
  type?: string
}

export type OrlonTurn = {
  conversationId?: string
  messageId?: string
  /** The model that answered this turn, for rating it. */
  model?: string
  searched: boolean
  research: boolean
  sources: OrlonSource[]
  steps: PublicActivity[]
  /** Orlon's corrected final reply, when it differs from what streamed. */
  content?: string
  /** The reply was redone: the text before this offset is the thin first try. */
  cutAt?: number
  /** The model stopped at its output limit, so the answer is incomplete. */
  truncated?: boolean
  /**
   * The turn needed current information, but the selected model has no web
   * search. The answer is from training data, and the person is told so
   * instead of being left to assume it is up to date.
   */
  noSearch?: boolean
  /** The person stopped this reply before it finished. */
  stopped?: boolean
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v)

function cleanSource(v: unknown): OrlonSource | null {
  if (!isObject(v) || typeof v.url !== "string") return null
  try {
    const u = new URL(v.url)
    if (u.protocol !== "https:" && u.protocol !== "http:") return null
  } catch {
    return null
  }
  const s = (x: unknown) => (typeof x === "string" && x ? x : undefined)
  return {
    url: v.url,
    title: s(v.title) || new URL(v.url).hostname.replace(/^www\./, ""),
    site: s(v.site),
    snippet: s(v.snippet),
    published: s(v.published),
    type: s(v.type),
  }
}

const sourcesOf = (v: unknown) =>
  (Array.isArray(v) ? v : []).map(cleanSource).filter(Boolean) as OrlonSource[]

/** Everything Orlon said about this reply, folded from its annotations. */
export function orlonTurnOf(annotations: unknown): OrlonTurn | null {
  if (!Array.isArray(annotations)) return null
  let found = false
  const turn: OrlonTurn = { searched: false, research: false, sources: [], steps: [] }
  for (const a of annotations) {
    if (!isObject(a) || typeof a.type !== "string") continue
    if (a.type === ORLON_ANNOTATION.turn) {
      found = true
      if (typeof a.conversationId === "string") turn.conversationId = a.conversationId
      if (typeof a.model === "string" && a.model) turn.model = a.model
      turn.research = a.research === true
    } else if (a.type === ORLON_ANNOTATION.activity) {
      found = true
      // Older chats saved snapshots. Current streams send one small change.
      if (Array.isArray(a.steps)) turn.steps = []
      const changes = Array.isArray(a.steps) ? a.steps.slice(-64) : [a.step]
      for (const raw of changes) {
        if (!isObject(raw)) continue
        const step = publicActivity(raw.id, raw.phase, raw.state, raw.status)
        if (!step) continue
        const previous = turn.steps.findIndex((item) => item.id === step.id)
        if (previous >= 0) turn.steps.splice(previous, 1)
        if (turn.steps.length >= 64) turn.steps.shift()
        turn.steps.push(step)
      }
    } else if (a.type === ORLON_ANNOTATION.sources) {
      found = true
      turn.sources = sourcesOf(a.sources)
    } else if (a.type === ORLON_ANNOTATION.escalate) {
      found = true
      if (typeof a.at === "number" && a.at >= 0) turn.cutAt = a.at
      turn.steps = []
      // The redo brings its own sources.
      turn.sources = []
      turn.content = undefined
    } else if (a.type === ORLON_ANNOTATION.truncated) {
      found = true
      turn.truncated = a.truncated !== false
    } else if (a.type === ORLON_ANNOTATION.noSearch) {
      found = true
      turn.noSearch = a.noSearch !== false
    } else if (a.type === ORLON_ANNOTATION.stopped) {
      found = true
      turn.stopped = a.stopped !== false
    } else if (a.type === ORLON_ANNOTATION.done) {
      found = true
      if (typeof a.conversationId === "string" && a.conversationId)
        turn.conversationId = a.conversationId
      if (typeof a.messageId === "string") turn.messageId = a.messageId
      turn.searched = a.searched === true
      const final = sourcesOf(a.sources)
      if (final.length) turn.sources = final
      if (typeof a.content === "string") turn.content = a.content
    }
  }
  return found ? turn : null
}

/** Displayed reply text after any Orlon pipeline redo (`content` / `cutAt`). */
export function displayAssistantText(
  streamedText: string,
  annotations: unknown
): string {
  const turn = orlonTurnOf(annotations)
  if (typeof turn?.content === "string") return turn.content
  if (turn?.cutAt != null) return streamedText.slice(turn.cutAt).trimStart()
  return streamedText
}

/** The Orlon conversation a chat's messages belong to (newest wins). */
export function conversationOf(messages: { annotations?: unknown }[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const turn = orlonTurnOf(messages[i].annotations)
    if (turn?.conversationId) return turn.conversationId
  }
  return null
}
