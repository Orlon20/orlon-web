/**
 * Conversation context analysis and token-budgeted history management.
 *
 * Extracts active user corrections, persistent session constraints, follow-up
 * referents, and topic switches across turns without extra LLM calls, and
 * compacts older turns to fit each model's context window.
 */

export type ContextMessage = {
  role: string
  content?: unknown
  parts?: Array<{ type?: string; text?: string }>
}

export type ConversationAnalysis = {
  /** The turn continues the conversation rather than starting a new subject. */
  isFollowUp: boolean
  /**
   * The turn points back at earlier material instead of naming its own
   * subject: a pronoun, an ordinal ("the second one"), a continuation
   * ("and dinner?") or a revision ("make it shorter").
   *
   * This is stricter than `isFollowUp` on purpose. It is what suppresses a web
   * search and what resolves a referent, so a short question that names its
   * own subject ("who is the ceo of figma") must not qualify: the old shared
   * heuristic silently dropped search for any message under 28 characters.
   */
  isAnaphoric: boolean
  /** The turn asks to change the previous answer rather than ask something new. */
  isRevision: boolean
  isTopicSwitch: boolean
  corrections: string[]
  constraints: string[]
  referentSummary: string | null
  /** Compact, token-bounded instruction brief injected only when non-empty. */
  contextBrief: string
}

export const GENERATED_UI_FENCE_RE =
  /```(?:orlon-ui|orlon-images|adaptive-ui|intelligent-ui|smart-ui|interactive-ui|adaptive)\b[\s\S]*?```/g

const ANAPHORIC_FOLLOWUP =
  /^(?:why\??|how\??|what about|and\s+(?:for|with|what)|same\s+(?:for|thing)|do\s+the\s+same|make\s+(?:it|that|this)|can\s+you\s+(?:make|shorten|expand|explain|simplify|fix|update|change|translate|rewrite)\s+(?:it|that|this)|(?:the\s+)?(?:first|second|third|last|previous|other)\s+one\b|(?:fix|explain|update|improve|shorten|expand|compare|add)\s+(?:it|that|this|those|them)\b)/i

/**
 * A fragment that continues the previous turn: "and dinner?", "so what next?"
 */
const CONTINUATION = /^(?:and|but|so|then|also|plus)\b/i

/**
 * A turn that revises the previous answer instead of asking something new.
 *
 * These arrive constantly in real use ("make it better", "no, the other one",
 * "combine those", "continue") and used to carry no instruction at all: the
 * model would often restart from scratch and drop everything that had not been
 * mentioned. Matching here lets the brief say what to preserve.
 */
const REVISION =
  /^(?:please\s+)?(?:make\s+(?:it|that|this|them|those)\b|(?:do|try)\s+(?:it\s+)?again\b|once\s+more|one\s+more|another\s+(?:version|one|take|pass|go)\b|continue|carry\s+on|keep\s+going|go\s+on|shorter|longer|better|improve\b|rewrite|re-?write|redo|re-?do|combine|merge|no,?\s+(?:the\s+)?other|the\s+other\s+one|instead\b|not\s+that\b|same\s+but|now\s+(?:do|make|try)\b)/i

const SOCIAL_ACK =
  /^(?:hi|hello|hey|thx|thanks(?:\s+(?:so\s+much|a\s+lot))?|thank\s+you(?:\s+(?:so\s+much|very\s+much))?|ok|okay|got\s+it|cool|nice|great)[\s!.]*$/i

const EXPLICIT_TOPIC_SWITCH =
  /^(?:new\s+topic|unrelated|switching\s+(?:topics?|subjects?)|different\s+question|by\s+the\s+way|on\s+another\s+note|forget\s+(?:that|all\s+that))\b/i

const CORRECTION_RE =
  /(?:^|[.!?\n]\s*)(?:actually|no,?\s+i\s+meant|sorry,?\s+i\s+meant|wait,?\s+not\b|correction:|instead\s+of\b|scratch\s+that|let'?s\s+switch\s+to|don'?t\s+use\b|forget\s+[a-z0-9._-]+|not\s+\w+,?\s+use\b)[^\n.!?]{3,160}/gi

const CONSTRAINT_RE =
  /\b(?:always\s+(?:use|reply|respond|answer|write|include|keep|format)|never\s+(?:use|include|mention)|i\s+(?:prefer|like|usually\s+use|want)\s+[^.!?\n]{3,60}|keep\s+(?:it|answers?|responses?)\s+(?:under|below|short|brief|concise)|(?:in|using)\s+(?:typescript|javascript|python|go|rust|json|yaml|markdown|spanish|french|german|british\s+english|metric|imperial)|without\s+(?:external\s+)?(?:libraries|dependencies|packages|frameworks)|no\s+(?:external\s+)?(?:libraries|dependencies|packages))\b[^\n.!?]{0,90}/gi

const DRAFT_EDIT_TURN_RE =
  /^\s*(?:please\s+)?(?:improve|imrpove|improv|imporve|polish|refine|tighten|edit|revise|reword|rephrase|proofread|proof-read|clean up|shorten|condense|trim|expand|rewrite|re-?write|restructure|format|paraphrase)(?:\s+(?:this|the\s+following))?\s*:/i

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "are", "you", "can", "use",
  "from", "into", "about", "what", "when", "where", "how", "why", "your",
  "have", "has", "was", "were", "will", "would", "could", "should", "make",
  "it", "is", "in", "on", "to", "of", "a", "an", "my", "me", "please",
])

export function extractMessageText(message: ContextMessage): string {
  if (typeof message.content === "string") return message.content
  if (Array.isArray(message.content)) {
    return message.content
      .map((part) => {
        if (typeof part === "string") return part
        if (
          part &&
          typeof part === "object" &&
          "type" in part &&
          (part as { type?: unknown }).type === "text" &&
          typeof (part as { text?: unknown }).text === "string"
        ) {
          return (part as { text: string }).text
        }
        return ""
      })
      .filter(Boolean)
      .join("\n")
  }
  if (Array.isArray(message.parts)) {
    return message.parts
      .filter((p) => p?.type === "text" && typeof p.text === "string")
      .map((p) => p.text!)
      .join("\n")
  }
  return ""
}

export function stripGeneratedUiBlocks(text: string): string {
  return text
    .replace(GENERATED_UI_FENCE_RE, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function contentTokens(text: string): Set<string> {
  const matches = text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []
  return new Set(matches.filter((w) => !STOPWORDS.has(w)))
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let intersection = 0
  for (const item of a) {
    if (b.has(item)) intersection += 1
  }
  const union = a.size + b.size - intersection
  return union > 0 ? intersection / union : 0
}

function cleanSnippet(text: string, max = 140): string {
  return text.replace(/\s+/g, " ").trim().slice(0, max)
}

function resolveOrdinalReferent(latest: string, assistantText: string): string | null {
  const items = assistantText
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*(?:[-*]|\d+[.)])\s+(.+)$/)?.[1]?.trim())
    .filter((item): item is string => Boolean(item))
  if (items.length < 2) return null

  const ordinalMatch = latest.match(
    /\b(?:(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|last)|(?:option|number|#)\s*([1-5]))\b/i
  )
  if (!ordinalMatch) return null
  const token = (ordinalMatch[1] || ordinalMatch[2] || "").toLowerCase()
  const indexMap: Record<string, number> = {
    first: 0, "1st": 0, "1": 0,
    second: 1, "2nd": 1, "2": 1,
    third: 2, "3rd": 2, "3": 2,
    fourth: 3, "4th": 3, "4": 3,
    fifth: 4, "5th": 4, "5": 4,
    last: items.length - 1,
  }
  const idx = indexMap[token]
  return idx !== undefined && items[idx] ? cleanSnippet(items[idx], 160) : null
}

export function analyzeConversation(
  messages: ContextMessage[],
  latestText?: string
): ConversationAnalysis {
  const userTurns = messages.filter((m) => m.role === "user")
  const latest =
    latestText?.trim() ??
    (userTurns.length ? extractMessageText(userTurns[userTurns.length - 1]).trim() : "")

  const priorMessages =
    latestText !== undefined
      ? messages
      : messages.slice(0, Math.max(0, messages.lastIndexOf(userTurns[userTurns.length - 1])))

  const priorUsers = priorMessages.filter((m) => m.role === "user")
  const lastAssistant = [...priorMessages]
    .reverse()
    .find((m) => m.role === "assistant")

  const hasOrdinalOrEntityRef =
    /\b(?:first|1st|second|2nd|third|3rd|last|previous)\s+(?:one|option|item)\b|\b(?:option|number|#)\s*[1-5]\b|\bto\s+that\s+\w+\b|\b(?:instead|same\s+thing)\b/i.test(
      latest
    )

  const hasReferenceCue =
    ANAPHORIC_FOLLOWUP.test(latest) ||
    hasOrdinalOrEntityRef ||
    /\b(?:it|that|this|those|them)\b/i.test(latest) ||
    CORRECTION_RE.test(latest)
  CORRECTION_RE.lastIndex = 0

  const isFollowUp =
    priorUsers.length > 0 &&
    !EXPLICIT_TOPIC_SWITCH.test(latest) &&
    !SOCIAL_ACK.test(latest) &&
    (ANAPHORIC_FOLLOWUP.test(latest) ||
      hasOrdinalOrEntityRef ||
      (latest.length > 0 && latest.length <= 28))

  const isRevision =
    priorUsers.length > 0 &&
    !SOCIAL_ACK.test(latest) &&
    REVISION.test(latest.trim())

  // A real backward reference, not merely a short message. This is what may
  // suppress a web search, so it stays strict: a 24-character question about
  // something new ("who is the ceo of figma") must still reach the search
  // layer even in the middle of a long conversation.
  const isAnaphoric =
    priorUsers.length > 0 &&
    !EXPLICIT_TOPIC_SWITCH.test(latest) &&
    !SOCIAL_ACK.test(latest) &&
    (isRevision ||
      ANAPHORIC_FOLLOWUP.test(latest) ||
      hasOrdinalOrEntityRef ||
      CONTINUATION.test(latest))

  let isTopicSwitch = false
  if (priorUsers.length > 0 && latest) {
    if (EXPLICIT_TOPIC_SWITCH.test(latest)) {
      isTopicSwitch = true
    } else if (!isFollowUp && !hasReferenceCue && latest.length >= 24) {
      const latestTokens = contentTokens(latest)
      const prevTokens = contentTokens(
        priorUsers
          .slice(-2)
          .map(extractMessageText)
          .join(" ")
      )
      if (latestTokens.size >= 3 && prevTokens.size >= 3 && jaccard(latestTokens, prevTokens) === 0) {
        isTopicSwitch = true
      }
    }
  }

  // Extract corrections (most recent wins, deduplicated).
  const correctionList: string[] = []
  const seenCorrections = new Set<string>()
  const scanForCorrections = [...priorUsers.slice(-4).map(extractMessageText), latest]
  for (const text of scanForCorrections.reverse()) {
    const matches = text.match(CORRECTION_RE) ?? []
    for (const m of matches) {
      const cleaned = cleanSnippet(m, 140)
      const key = cleaned.toLowerCase()
      if (cleaned && !seenCorrections.has(key)) {
        seenCorrections.add(key)
        correctionList.push(cleaned)
      }
      if (correctionList.length >= 2) break
    }
    if (correctionList.length >= 2) break
  }

  // Extract persistent session constraints unless the user explicitly reset/switched topic.
  const constraintList: string[] = []
  const seenConstraints = new Set<string>()
  if (!isTopicSwitch) {
    for (const msg of [...priorUsers, ...(latest ? [{ role: "user", content: latest }] : [])]) {
      const text = extractMessageText(msg)
      const matches = text.match(CONSTRAINT_RE) ?? []
      for (const m of matches) {
        const cleaned = cleanSnippet(m, 110)
        const key = cleaned.toLowerCase()
        if (cleaned && !seenConstraints.has(key)) {
          seenConstraints.add(key)
          constraintList.push(cleaned)
        }
      }
    }
  }
  const constraints = constraintList.slice(-4)

  // Resolve anaphoric/ordinal follow-up referent from the immediately preceding turn.
  let referentSummary: string | null = null
  const lastAssistantText = isFollowUp && lastAssistant
    ? stripGeneratedUiBlocks(extractMessageText(lastAssistant))
    : ""
  if (lastAssistantText) {
    const ordinalItem = resolveOrdinalReferent(latest, lastAssistantText)
    if (ordinalItem) {
      referentSummary = `Item referenced: "${ordinalItem}"`
    } else if (lastAssistantText.length > 220) {
      referentSummary = cleanSnippet(lastAssistantText, 180)
    }
  }

  const isDraftEditing = DRAFT_EDIT_TURN_RE.test(latest)

  const isUnderspecifiedFollowUp =
    isFollowUp &&
    !isRevision &&
    !isDraftEditing &&
    latest.length <= 24 &&
    !hasOrdinalOrEntityRef &&
    lastAssistantText.length > 0 &&
    !/```/.test(lastAssistantText)

  const briefParts: string[] = []
  if (isDraftEditing) {
    briefParts.push("Draft-editing turn: return the improved text directly, changing only what the request asks for and keeping the rest of their wording intact. Do not lecture or fact-check the draft.")
  }
  if (isRevision && !isDraftEditing) {
    briefParts.push(
      "This turn revises your previous answer. Change only what was asked and keep everything else (structure, facts, wording, tone) intact. Return the revised version in full; do not restart the task, ask which part they mean, or summarise what you changed."
    )
  }
  if (isUnderspecifiedFollowUp) {
    briefParts.push("Short follow-up: answer the most likely reading directly and name the assumption in one clause rather than stopping to ask.")
  }
  if (correctionList.length) {
    briefParts.push(
      `The user corrected the earlier reading (${correctionList.join("; ")}). Reassess from the correction, say briefly what you had wrong, and answer the corrected request; do not defend the old reading.`
    )
  }
  if (constraints.length) {
    briefParts.push(`Active conversation constraints: ${constraints.join("; ")}.`)
  }
  if (referentSummary) {
    briefParts.push(`Follow-up refers to previous answer: "${referentSummary}..."`)
  }
  if (isTopicSwitch) {
    briefParts.push("New topic started: do not carry over unrelated task constraints from earlier turns.")
  }

  return {
    isFollowUp,
    isAnaphoric,
    isRevision,
    isTopicSwitch,
    corrections: correctionList,
    constraints,
    referentSummary,
    contextBrief: briefParts.join(" ").slice(0, 620),
  }
}

function approxTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

/**
 * Compact conversation history to fit safely inside a model's context budget
 * while preserving the most recent turns verbatim and stripping bulky widget markup
 * from older assistant responses.
 */
export function budgetMessages<T extends ContextMessage>(
  messages: T[],
  maxTokens = 24_000
): T[] {
  const safeBudget = Math.max(2000, maxTokens)
  const total = messages.length
  if (total === 0) return messages

  // Always strip old UI fences on older assistant messages.
  const normalized = messages.map((msg, index) => {
    const isRecent = index >= total - 4
    if (msg.role !== "assistant" || isRecent) return msg
    const raw = extractMessageText(msg)
    const stripped = stripGeneratedUiBlocks(raw)
    if (stripped === raw) return msg
    const nextText = stripped || "[rendered interactive view]"
    if (typeof msg.content === "string") {
      return { ...msg, content: nextText }
    }
    return msg
  })

  const estimateAll = (list: T[]) =>
    list.reduce((sum, m) => sum + approxTokens(extractMessageText(m)) + 8, 0)

  if (estimateAll(normalized) <= safeBudget) return normalized

  // Keep the first user message (anchor) and the last 4 messages intact; trim middle turns first.
  const result = [...normalized]
  for (let i = 1; i < Math.max(1, result.length - 4); i++) {
    if (estimateAll(result) <= safeBudget) break
    const msg = result[i]
    const text = extractMessageText(msg)
    if (text.length > 360 && typeof msg.content === "string") {
      result[i] = {
        ...msg,
        content: `${text.slice(0, 220)}… [earlier context trimmed] …${text.slice(-100)}`,
      }
    }
  }

  // If still over budget, drop the oldest turns. Whole messages are dropped
  // from the front and the window is re-aligned to a user message, so roles
  // keep alternating: Anthropic rejects two consecutive user turns, and an
  // assistant turn with no question above it is worse than no context at all.
  while (result.length > 5 && estimateAll(result) > safeBudget) {
    result.shift()
    while (result.length > 4 && result[0]?.role !== "user") result.shift()
  }

  return result
}
