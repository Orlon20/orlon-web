/**
 * Account-scoped client memory for instant cross-chat recall and preference continuity.
 *
 * Captures explicit "remember ..." requests, standing preferences, and conversational
 * facts (identity, role, location, timezone, stack, projects) across multi-sentence turns
 * while replacing stale values in the same attribute slot (e.g. name or location changes)
 * and honoring explicit "forget ..." removals.
 */

import { ANSWER_PREFERENCE, isStandingAnswerPreference } from "./answer-preference"

const STORAGE_PREFIX = "orlon_local_memory_v1:"
const PREFS_PREFIX = "orlon_memory_prefs_v1:"
const MAX_ITEMS = 40
const MAX_NOTE_LEN = 180

type FactPattern = {
  slot?: string
  re: RegExp
}

const CODE_FENCE_RE = /```[\s\S]*?```/g

const EXPLICIT_REMEMBER_RE =
  /^(?:please\s+)?(?:remember|keep in mind|don'?t forget|do not forget|note|fyi)(?:\s+that)?[:,]?\s+(.{4,170})$/i

const CLAUSE_FACT_PATTERNS: FactPattern[] = [
  {
    slot: "identity:name",
    re: /\b(?:my\s+name\s+is|call\s+me|you\s+can\s+call\s+me)\s+([A-Za-z][A-Za-z' -]{1,36}?)(?=\s*(?:[,.;!?]|$|\band\b|\bbut\b|\bso\b))/i,
  },
  {
    slot: "identity:name",
    // Names are title-cased. Keeping this regex case-sensitive for the name
    // prevents ordinary facts ("I'm allergic", "I'm on UTC+2") being captured
    // as a name before their own pattern runs.
    re: /\b(?:[Ii]'?m|[Ii]\s+am)\s+(?!(?:sorry|trying|not|tired|sure|ready|good|fine|ok|okay|here|back|new|working|building|looking|using|learning|studying|doing|making|asking|wondering|happy|glad|interested|confused|stuck|having|running|getting|a|an|the|from|based|located|in|on|at|with)\b)([\p{Lu}][\p{Ll}]{1,24}(?:\s+[\p{Lu}][\p{Ll}]{1,24})?)(?=\s*(?:[,.;!?]|$|\band\b))/u,
  },
  {
    slot: "identity:pronouns",
    re: /\b(my\s+pronouns\s+are\s+[^.!?\n,;]{2,40})/i,
  },
  {
    slot: "identity:location",
    re: /\b((?:i\s+live\s+in|i'?m\s+from|i\s+am\s+from|i'?m\s+based\s+in|i\s+am\s+based\s+in|i'?m\s+located\s+in|i\s+moved\s+to)\s+[^.!?\n;]{2,60}?)(?=\s*(?:[.!?\n;]|$|\band\s+(?:i|my|we)\b))/i,
  },
  {
    slot: "identity:timezone",
    re: /\b((?:my\s+time\s?zone\s+is|i'?m\s+in\s+(?:the\s+)?[a-z/ ]*time\s?zone|i'?m\s+on\s+(?:utc|gmt|est|edt|pst|pdt|cst|cdt|mst|mdt|ist|cet|bst))\b[^.!?\n;]{0,40})/i,
  },
  {
    slot: "identity:role",
    re: /\b((?:i\s+work\s+as|i'?m\s+a|i\s+am\s+a)\s+(?:software|frontend|backend|full[- ]?stack|systems?|ml|ai|data|devops|security|product|ui\/?ux)?\s*(?:engineer|developer|designer|founder|architect|scientist|researcher|student|doctor|teacher|manager|writer|freelancer|creator|maker|consultant|analyst)[^.!?\n;]{0,50})/i,
  },
  {
    slot: "identity:employer",
    re: /\b(i\s+work\s+(?:at|for)\s+[^.!?\n,;]{2,60})/i,
  },
  {
    slot: "work:project",
    re: /\b((?:i'?m\s+building|we'?re\s+building|my\s+(?:current\s+)?project\s+is|our\s+app\s+is)\s+[^.!?\n;]{3,90})/i,
  },
  {
    slot: "work:stack",
    re: /\b((?:my\s+(?:tech\s+)?stack\s+is|i\s+(?:mostly|usually|always)\s+use|we\s+use)\s+[^.!?\n;]{3,90})/i,
  },
  {
    slot: "allergy",
    re: /\b(i'?m\s+allergic\s+to\s+[^.!?\n,;]{2,60})/i,
  },
  {
    re: /\b(my\s+(?:friend(?:'s|s)?\s+name|freind(?:'s|s)?\s+name|partner(?:'s)?\s+name|spouse(?:'s)?\s+name|brother(?:'s)?\s+name|sister(?:'s)?\s+name|dog(?:'s)?\s+name|cat(?:'s)?\s+name|pet(?:'s)?\s+name|company(?:'s)?\s+name|birthday|goal|favourite\s+\w+|favorite\s+\w+)\s+(?:is|are)\s+[^.!?\n;]{1,80})/i,
  },
  {
    re: /\b(i\s+(?:prefer|always\s+use|never\s+use|hate|dislike)\s+[^.!?\n;]{2,80})/i,
  },
]

const FORGET_PATTERN =
  /^\s*(?:please\s+)?(?:forget(?:\s+(?:about|that|my\s+memory\s+(?:of|about)))?|delete(?:\s+the)?\s+memory(?:\s+(?:of|about))?|remove(?:\s+from)?\s+memory)\s+(.{2,100})$/i

const FORGET_CLEAR_ALL =
  /^(?:everything|all(?:\s+(?:of\s+)?(?:my|the))?\s+memories|all)$/i

/** Words that point at a conversation topic instead of naming a saved memory. */
const FORGET_STOPWORDS = new Set([
  "about", "after", "all", "also", "and", "anything", "are", "been", "before",
  "being", "but", "can", "could", "did", "does", "earlier", "everything", "for",
  "from", "had", "has", "have", "her", "here", "him", "his", "how", "into",
  "its", "just", "last", "may", "memory", "memories", "might", "mine", "must",
  "note", "notes", "nothing", "now", "ok", "okay", "one", "ones", "our", "ours",
  "please", "previous", "prior", "really", "saved", "shall", "she", "should",
  "some", "something", "stuff", "thanks", "that", "the", "their", "them", "then",
  "there", "these", "they", "thing", "things", "this", "those", "too", "very",
  "was", "were", "what", "when", "where", "which", "who", "why", "will", "with",
  "would", "your", "yours",
])

function forgetTerms(query: string): string[] {
  return [
    ...new Set(
      (query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
        (word) => word.length >= 3 && !FORGET_STOPWORDS.has(word)
      )
    ),
  ]
}

export { ANSWER_PREFERENCE }

/** The one storage scope used by both chat and Settings for an Orlon account. */
export function accountMemoryScope(username?: string | null): string {
  const trimmed = username?.trim()
  return trimmed ? `user-${trimmed}` : "guest"
}

/** Groups of preferences that replace each other: a newer one on an axis wins. */
const AXES: RegExp[] = [
  /\b(?:short|shorter|brief|concise|long|longer|detail(?:ed)?|in[- ]depth|wordy|rambl\w*|to the point|tl;?dr)\b/i,
  /\b(?:casual|formal|friendly|professional|chill|slang|tone)\b/i,
  /\bemojis?\b/i,
  /\b(?:bullets?|bullet points?|lists?|tables?|headings?)\b/i,
  /\b(?:metric|imperial|units?)\b/i,
  /\b(?:simple|simpler|easy|easier|jargon|eli5|like i'?m)\b/i,
]

function slotOfNote(note: string): string | null {
  if (
    /^(?:my\s+name\s+is|call\s+me|you\s+can\s+call\s+me)\b/i.test(note) ||
    /^(?:[Ii]'?m|[Ii]\s+am)\s+\p{Lu}/u.test(note)
  ) {
    return "identity:name"
  }
  if (/\bmy\s+pronouns\s+are\b/i.test(note)) return "identity:pronouns"
  if (/\b(?:i\s+live\s+in|i'?m\s+from|i\s+am\s+from|i'?m\s+based\s+in|i\s+am\s+based\s+in|i'?m\s+located\s+in|i\s+moved\s+to)\b/i.test(note)) {
    return "identity:location"
  }
  if (/\b(?:time\s?zone\s+is|on\s+(?:utc|gmt|est|edt|pst|pdt|cst|cdt|mst|mdt|ist|cet|bst))\b/i.test(note)) {
    return "identity:timezone"
  }
  if (/\b(?:i\s+work\s+as|i'?m\s+a|i\s+am\s+a)\b/i.test(note)) return "identity:role"
  if (/\bi'?m\s+allergic\s+to\b/i.test(note)) return "allergy"
  if (/\bi\s+work\s+(?:at|for)\b/i.test(note)) return "identity:employer"
  if (/\bmy\s+(?:tech\s+)?stack\s+is\b/i.test(note)) return "work:stack"
  return null
}

function cleanNote(raw: string): string {
  return raw
    .replace(/\b(?:okay|ok|please|thanks|thx)\s*[?!.]*$/i, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[.!,;:]+$/, "")
    .trim()
    .slice(0, MAX_NOTE_LEN)
}

function storageKey(scope: string | null | undefined): string {
  const safeScope = scope && /^[\w-]{1,80}$/.test(scope) ? scope : "guest"
  return `${STORAGE_PREFIX}${safeScope}`
}

function prefsKey(scope: string | null | undefined): string {
  const safeScope = scope && /^[\w-]{1,80}$/.test(scope) ? scope : "guest"
  return `${PREFS_PREFIX}${safeScope}`
}

export function readClientMemoryPreferences(scope?: string | null): {
  enabled: boolean
  history_enabled: boolean
} {
  if (typeof window === "undefined") {
    return { enabled: true, history_enabled: true }
  }
  try {
    const raw = window.localStorage.getItem(prefsKey(scope))
    if (!raw) return { enabled: true, history_enabled: true }
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return {
      enabled: parsed.enabled !== false,
      history_enabled: parsed.history_enabled !== false,
    }
  } catch {
    return { enabled: true, history_enabled: true }
  }
}

export function writeClientMemoryPreferences(
  scope: string | null | undefined,
  patch: Partial<{ enabled: boolean; history_enabled: boolean }>
) {
  if (typeof window === "undefined") return { enabled: true, history_enabled: true }
  const current = readClientMemoryPreferences(scope)
  const next = {
    enabled: patch.enabled ?? current.enabled,
    history_enabled: patch.history_enabled ?? current.history_enabled,
  }
  try {
    window.localStorage.setItem(prefsKey(scope), JSON.stringify(next))
  } catch {
    /* ignore storage errors */
  }
  return next
}

function splitClauses(text: string): string[] {
  const withoutCode = text.replace(CODE_FENCE_RE, " ").trim()
  if (!withoutCode) return []
  return withoutCode
    .split(/(?:[\n.!?;]+|(?:\s+(?:also|btw|by the way|and)\s+))/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 4)
}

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

export function extractRememberedFacts(text: string): string[] {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 1000) return []
  const clauses = splitClauses(trimmed)
  const found: string[] = []
  const seen = new Set<string>()

  const push = (raw: string, normalizeName = false) => {
    let note = cleanNote(raw)
    if (!note || note.length < 4) return
    if (normalizeName && !/^(?:my\s+name|call\s+me|i'?m\s)/i.test(note)) {
      note = `Call me ${note}`
    }
    const lower = note.toLowerCase()
    if (seen.has(lower)) return
    seen.add(lower)
    found.push(note)
  }

  for (const clause of clauses) {
    if (clause.endsWith("?")) continue

    const explicit = clause.match(EXPLICIT_REMEMBER_RE)
    if (explicit?.[1]) {
      const inner = explicit[1].trim()
      // Ignore imperative coding/task prompts like "remember to add tests"
      if (!/^to\s+(?:check|add|fix|update|include|use|verify|test|return|keep)\b/i.test(inner)) {
        push(inner)
        continue
      }
    }

    for (const pattern of CLAUSE_FACT_PATTERNS) {
      const m = clause.match(pattern.re)
      if (!m?.[1]) continue
      // Avoid accidental capture from hypothetical questions ("if I live in...")
      if (/^(?:if|suppose|assuming|pretend|imagine|what if)\b/i.test(clause)) continue
      push(m[1], pattern.slot === "identity:name")
      break
    }
  }

  return found
}

export function extractRememberedFact(text: string): string | null {
  return extractRememberedFacts(text)[0] ?? null
}

export function extractForgetQuery(text: string): string | null {
  const trimmed = text.trim()
  if (trimmed.length > 160 || trimmed.endsWith("?")) return null
  const m = trimmed.match(FORGET_PATTERN)
  if (!m?.[1]) return null
  const cleaned = cleanNote(m[1]).toLowerCase()
  if (!cleaned || cleaned.length < 2) return null
  if (FORGET_CLEAR_ALL.test(cleaned)) return cleaned
  // "Forget about it/that/that earlier bug" refers to the conversation, not a saved note.
  if (/^(?:it|that|this|those|these)\b/i.test(cleaned)) return null
  const terms = forgetTerms(cleaned)
  if (terms.length === 0) return null
  if (terms.length === 1 && /^(?:earlier|previous|last|prior)\b/i.test(cleaned)) {
    return null
  }
  return cleaned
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

export function addLocalMemoryNote(
  text: string,
  scope?: string | null
): string[] {
  if (typeof window === "undefined") return []
  const cleaned = cleanNote(text)
  if (cleaned.length < 3) return readLocalMemories(scope)
  const current = readLocalMemories(scope)
  const lower = cleaned.toLowerCase()
  const next = [...current.filter((item) => item.toLowerCase() !== lower), cleaned].slice(
    -MAX_ITEMS
  )
  try {
    window.localStorage.setItem(storageKey(scope), JSON.stringify(next))
  } catch {
    /* ignore quota errors */
  }
  return next
}

export function removeLocalMemoryByText(
  text: string,
  scope?: string | null
): string[] {
  if (typeof window === "undefined") return []
  const lower = text.trim().toLowerCase()
  const next = readLocalMemories(scope).filter(
    (item) => item.trim().toLowerCase() !== lower
  )
  try {
    window.localStorage.setItem(storageKey(scope), JSON.stringify(next))
  } catch {
    /* ignore storage errors */
  }
  return next
}

export function clearLocalMemories(scope?: string | null): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(storageKey(scope))
  } catch {
    /* ignore storage errors */
  }
}

export function updateLocalMemoriesFromTurn(
  text: string,
  scope?: string | null
): string[] {
  if (typeof window === "undefined") return []
  if (!readClientMemoryPreferences(scope).enabled) return []
  const current = readLocalMemories(scope)
  let next = [...current]

  const forget = extractForgetQuery(text)
  if (forget) {
    if (FORGET_CLEAR_ALL.test(forget)) {
      next = []
    } else {
      const terms = forgetTerms(forget)
      if (terms.length) {
        next = next.filter((item) => {
          const lower = item.toLowerCase()
          if (lower.includes(forget)) return false
          const tokens = new Set(lower.match(/[\p{L}\p{N}]+/gu) ?? [])
          return !terms.every((term) => tokens.has(term))
        })
      }
    }
  } else {
    const preference = extractAnswerPreference(text)
    if (preference) {
      const replaces = supersededBy(preference)
      next = [...next.filter((item) => !replaces(item)), preference].slice(
        -MAX_ITEMS
      )
    }

    const facts = extractRememberedFacts(text)
    for (const fact of facts) {
      if (preference && fact.toLowerCase() === preference.slice(ANSWER_PREFERENCE.length).toLowerCase()) {
        continue
      }
      const slot = slotOfNote(fact)
      const lower = fact.toLowerCase()
      next = next.filter((item) => {
        if (item.toLowerCase() === lower) return false
        if (slot && slotOfNote(item) === slot) return false
        return true
      })
      next = [...next, fact].slice(-MAX_ITEMS)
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
