/**
 * Lightweight, account-scoped client memory for instant cross-chat recall.
 *
 * Captures explicit personal facts & preferences ("my friend's name is John",
 * "call me Alex", "remember that I prefer metric") and "forget ..." removals
 * locally per account scope (`userId` or `"guest"`), so even guest sessions or
 * brand-new chats recall user-stated context immediately.
 */

import { ANSWER_PREFERENCE, isStandingAnswerPreference } from "./answer-preference"

const STORAGE_PREFIX = "orlon_local_memory_v1:"
const MAX_ITEMS = 25
const MAX_NOTE_LEN = 140

const EXPLICIT_FACT_PATTERNS: RegExp[] = [
  /^\s*(?:please\s+)?remember(?:\s+that)?\s+(.{4,130})$/i,
  /^\s*(?:note\s+that|fyi[,:]?)\s+(.{4,130})$/i,
  /^\s*(my\s+(?:name|friend(?:'s|s)?\s+name|freind(?:'s|s)?\s+name|partner(?:'s)?\s+name|dog(?:'s)?\s+name|cat(?:'s)?\s+name|job|role|goal|timezone|favorite\s+\w+|favourite\s+\w+)\s+(?:is|are)\s+[^.!?\n]{1,80})/i,
  /^\s*(call\s+me\s+[^.!?\n]{1,50})/i,
  /^\s*(i\s+(?:prefer|always\s+use|usually\s+use|live\s+in|work\s+(?:at|as|in))\s+[^.!?\n]{2,80})/i,
]

const FORGET_PATTERN = /^\s*(?:please\s+)?forget\s+(?:that\s+)?(.{2,80})$/i

export { ANSWER_PREFERENCE }

/** Groups of preferences that replace each other: a newer one on an axis wins. */
const AXES: RegExp[] = [
  /\b(?:short|shorter|brief|concise|long|longer|detail(?:ed)?|in[- ]depth|wordy|rambl\w*|to the point|tl;?dr)\b/i,
  /\b(?:casual|formal|friendly|professional|chill|slang|tone)\b/i,
  /\bemojis?\b/i,
  /\b(?:bullets?|bullet points?|lists?|tables?|headings?)\b/i,
  /\b(?:metric|imperial|units?)\b/i,
  /\b(?:simple|simpler|easy|easier|jargon|eli5|like i'?m)\b/i,
]

export function extractAnswerPreference(text: string): string | null {
  const trimmed = text.trim()
  if (!isStandingAnswerPreference(trimmed)) return null
  const note = cleanNote(trimmed.replace(/[.!?]+$/, ""))
  return note.length >= 6
    ? (ANSWER_PREFERENCE + note).slice(0, MAX_NOTE_LEN)
    : null
}

/** A newer preference replaces older ones about the same thing. */
function supersededBy(preference: string) {
  const axes = AXES.filter((axis) => axis.test(preference))
  return (item: string) =>
    item.startsWith(ANSWER_PREFERENCE) &&
    axes.some((axis) => axis.test(item))
}

function cleanNote(raw: string): string {
  return raw
    .replace(/\b(?:okay|ok|please|thanks|thx)\s*[?!.]*$/i, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NOTE_LEN)
}

function storageKey(scope: string | null | undefined): string {
  const safeScope = scope && /^[\w-]{1,80}$/.test(scope) ? scope : "guest"
  return `${STORAGE_PREFIX}${safeScope}`
}

export function extractRememberedFact(text: string): string | null {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 240) return null
  for (const re of EXPLICIT_FACT_PATTERNS) {
    const m = trimmed.match(re)
    if (m?.[1]) {
      const note = cleanNote(m[1])
      if (note.length >= 4) return note
    }
  }
  return null
}

export function extractForgetQuery(text: string): string | null {
  const m = text.trim().match(FORGET_PATTERN)
  return m?.[1] ? cleanNote(m[1]).toLowerCase() : null
}

export function readLocalMemories(scope?: string | null): string[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(storageKey(scope))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .slice(0, MAX_ITEMS)
  } catch {
    return []
  }
}

export function updateLocalMemoriesFromTurn(
  text: string,
  scope?: string | null
): string[] {
  if (typeof window === "undefined") return []
  const current = readLocalMemories(scope)
  let next = [...current]

  const forget = extractForgetQuery(text)
  if (forget) {
    const terms = forget.split(/\s+/).filter((w) => w.length >= 3)
    next = next.filter((item) => {
      const lower = item.toLowerCase()
      return !terms.some((t) => lower.includes(t))
    })
  } else {
    const preference = extractAnswerPreference(text)
    const fact = preference ? null : extractRememberedFact(text)
    if (preference) {
      const replaces = supersededBy(preference)
      next = [...next.filter((item) => !replaces(item)), preference].slice(
        -MAX_ITEMS
      )
    } else if (fact) {
      const lower = fact.toLowerCase()
      next = [...next.filter((item) => item.toLowerCase() !== lower), fact].slice(
        -MAX_ITEMS
      )
    }
  }

  if (
    next.length !== current.length ||
    next.some((item, idx) => item !== current[idx])
  ) {
    try {
      window.localStorage.setItem(storageKey(scope), JSON.stringify(next))
    } catch {
      /* ignore quota / privacy mode storage errors */
    }
  }
  return next
}
