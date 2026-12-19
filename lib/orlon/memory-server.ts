import { webFetch } from "./legacy-web"
import type { AccountMemory } from "./memory"
import { deviceId, SESSION_COOKIE } from "./session"

const inFlightMemory = new WeakMap<Request, Promise<AccountMemory | null>>()

export function invalidateMemoryCache(_token?: string | null) {
  // No cross-request cache is retained so toggling memory off takes effect immediately.
}

/** Memory lives alongside the account's chats in the private web worker. */
export function requestMemory(
  request: Request,
  token: string,
  { id, method = "GET", body, timeout = 8000 }: {
    id?: string
    method?: "GET" | "PATCH" | "DELETE"
    body?: string
    timeout?: number
  } = {}
) {
  const { device } = deviceId(request)
  return webFetch(id ? `/api/memories/${id}` : "/api/memories", {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      Cookie: `orlon_device=${device}; ${SESSION_COOKIE}=${encodeURIComponent(token)}`,
      "X-Orlon-Client": "web",
      "User-Agent": "Orlon-Web",
    },
    body,
    cache: "no-store",
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeout)]),
  })
}

/**
 * Reads the account's memory settings and notes once per request. Returns
 * null when the store is unreachable; callers can then keep using on-device
 * memory without waiting a second time for the same timeout.
 */
export async function readAccountMemory(request: Request, token: string): Promise<AccountMemory | null> {
  const inflight = inFlightMemory.get(request)
  if (inflight) return inflight

  const run = (async () => {
    try {
      const reply = await requestMemory(request, token, { timeout: 1500 })
      if (!reply.ok) return null
      return (await reply.json()) as AccountMemory
    } catch {
      return null
    }
  })()

  inFlightMemory.set(request, run)
  return run
}

/** The main pipeline reads memory itself. Direct providers get a short set of
 * account-wide (and optional project) notes so degraded chat still has continuity. */
export async function readDirectMemories(
  request: Request,
  token: string,
  latest: string,
  options?: {
    projectId?: string | null
    privateMode?: boolean
    complexity?: "low" | "medium" | "high"
  }
): Promise<string[]> {
  if (options?.privateMode) return []
  // A greeting or a sum cannot be improved by a saved preference, so the
  // request never leaves the server for one.
  if (!wantsMemories(latest)) return []
  const memory = await readAccountMemory(request, token)
  return memory && memory.enabled === true
    ? selectDirectMemories(memory, latest, options?.projectId, {
        complexity: options?.complexity,
      })
    : []
}

const MEMORY_STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "are", "you", "can", "use",
  "from", "into", "about", "what", "when", "where", "how", "why", "your",
  "have", "has", "was", "were", "will", "would", "could", "should",
])
const STANDING_PREFERENCE =
  /\b(name|prefer|always|never|timezone|time zone|metric|imperial|language|stack|work|role|live|located|pronouns?|currency|allergic|allergy)\b|^(?:call me|i live|i'?m from|i'?m based|i work|my name)\b/i
/**
 * How the person wants answers written. A style preference applies to every
 * reply, so it is kept even when the turn shares no words with it; a factual
 * note about a project is only useful when the turn is about that project.
 */
const RESPONSE_PREFERENCE =
  /^answer preference:|\b(?:concise|brief|short(?:er)?|detailed|verbose|long[- ]form|formal|informal|casual|tone|style|bullets?|tables?|markdown|emoji|step[- ]by[- ]step|plain english|no jargon|explain(?:ations?)?|examples?)\b/i
const META_MEMORY_QUERY =
  /\b(?:what do you (?:know|remember) about me|what have i told you|who am i|what'?s my name|what is my name|what should you call me|do you remember|about me|my (?:profile|preferences?|background|stack|timezone|location|constraints?)|tailor(?:ed)? (?:to|for) me|personalize)\b/i
const TRIVIAL_NO_MEMORY =
  /^(?:hi|hello|hey|thanks(?:\s+(?:so\s+much|a\s+lot|for\s+that))?|thank\s+you(?:\s+(?:so\s+much|very\s+much))?|ok|okay|yo|sup|got\s+it|cool|nice|great|good\s+(?:morning|afternoon|evening))[\s!.]*$/i
const PURE_MATH_NO_MEMORY =
  /^(?:what(?:'s| is)\s+)?[-+]?\d+(?:\.\d+)?\s*(?:%\s+of|[%+\-*/^]|plus|minus|times|divided by|mod)\s*[-+]?\d+(?:\.\d+)?\s*[?]?$/i

/** Whether a turn is worth a memory round trip at all.
 *
 * Greetings, thanks and pure arithmetic cannot be improved by a saved
 * preference, so the request never leaves the server for them. This is a
 * deterministic string test: it costs nothing and saves a network hop. */
export function wantsMemories(latest: string): boolean {
  const text = latest.trim()
  if (!text) return false
  return !TRIVIAL_NO_MEMORY.test(text) && !PURE_MATH_NO_MEMORY.test(text)
}

const CONTRADICTION_GROUPS: RegExp[][] = [
  [/\bmetric\b/i, /\bimperial\b/i],
  [/\bdark mode\b/i, /\blight mode\b/i],
  [/\bconcise\b|\bbrief\b|\bshort answers?\b/i, /\bdetailed\b|\blong answers?\b|\bcomprehensive\b/i],
  [/\bbritish english\b|\buk english\b/i, /\bamerican english\b|\bus english\b/i],
  [/\btypescript\b/i, /\bjavascript\b/i],
  [/\btabs\b/i, /\bspaces\b/i],
]

const EXCLUSIVE_SLOT_PATTERNS: RegExp[] = [
  /^(?:my\s+name\s+is|call\s+me|you\s+can\s+call\s+me)\b/i,
  /\bmy\s+pronouns\s+are\b/i,
  /\b(?:i\s+live\s+in|lives?\s+in|i'?m\s+from|i\s+am\s+from|i'?m\s+based\s+in|based\s+in|i'?m\s+located\s+in|located\s+in|i\s+moved\s+to)\b/i,
  /\b(?:my\s+time\s?zone\s+is|i'?m\s+on\s+(?:utc|gmt|est|edt|pst|pdt|cst|cdt|mst|mdt|ist|cet|bst))\b/i,
  /\b(?:i\s+work\s+as|works?\s+as|i'?m\s+a|i\s+am\s+a)\s+(?:software|frontend|backend|full[- ]?stack|systems?|ml|ai|data|devops|security|product|ui\/?ux)?\s*(?:engineer|developer|designer|founder|architect|scientist|researcher|student|doctor|teacher|manager|writer|freelancer|creator|maker|consultant|analyst)\b/i,
  /\bmy\s+(?:tech\s+)?stack\s+is\b/i,
]

const SEMANTIC_CLUSTERS: string[][] = [
  ["metric", "kilometer", "kilogram", "celsius", "liter", "gram", "meter", "unit", "imperial", "mile", "pound", "fahrenheit"],
  ["typescript", "javascript", "react", "next", "nextjs", "frontend", "css", "tailwind", "ui", "component", "browser", "dom"],
  ["backend", "api", "server", "endpoint", "worker", "route", "rest", "graphql", "node", "python", "go", "rust"],
  ["database", "sql", "postgres", "postgresql", "sqlite", "supabase", "d1", "schema", "query", "migration", "prisma"],
  ["deploy", "cloudflare", "wrangler", "vercel", "docker", "hosting", "production", "staging", "ci", "cd"],
  ["concise", "brief", "short", "summary", "terse", "detailed", "verbose", "explanation", "markdown", "bullet", "table"],
  ["timezone", "utc", "est", "pst", "gmt", "schedule", "morning", "evening", "calendar", "time", "date"],
  ["currency", "usd", "eur", "gbp", "cad", "aud", "price", "cost", "budget", "salary", "tax"],
  ["test", "testing", "lint", "typecheck", "vitest", "jest", "playwright", "debug", "error", "bug"],
  ["live", "located", "based", "city", "country", "state", "weather", "local", "nearby", "commute"],
  ["allergy", "allergic", "vegan", "vegetarian", "gluten", "peanut", "diet", "ingredient", "dinner", "meal"],
  ["work", "job", "role", "career", "company", "team", "startup", "founder", "resume", "interview"],
]

const TOKEN_TO_CONCEPTS = new Map<string, number[]>()
SEMANTIC_CLUSTERS.forEach((cluster, idx) => {
  for (const term of cluster) {
    const list = TOKEN_TO_CONCEPTS.get(term) ?? []
    list.push(idx)
    TOKEN_TO_CONCEPTS.set(term, list)
  }
})

function stemToken(word: string): string {
  if (word.length <= 4) return word
  return word.replace(/(?:ings?|ations?|ments?|ers?|ies|ied|ed|es|ly|s)$/i, "")
}

function tokenizeMemory(text: string): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []
  const out = new Set<string>()
  for (const w of words) {
    if (MEMORY_STOPWORDS.has(w)) continue
    const stemmed = stemToken(w)
    out.add(stemmed.length >= 2 ? stemmed : w)
  }
  return out
}

function hasDistinctNumbers(a: string, b: string): boolean {
  const numsA = a.match(/\d+/g)?.join(",") ?? ""
  const numsB = b.match(/\d+/g)?.join(",") ?? ""
  return numsA !== numsB
}

function conceptsOf(tokens: Set<string>): Set<number> {
  const concepts = new Set<number>()
  for (const t of tokens) {
    const ids = TOKEN_TO_CONCEPTS.get(t)
    if (ids) for (const id of ids) concepts.add(id)
  }
  return concepts
}

function jaccardOverlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0
  let hits = 0
  for (const w of a) if (b.has(w)) hits += 1
  return hits / (a.size + b.size - hits)
}

function contradicts(newer: string, older: string): boolean {
  for (const group of CONTRADICTION_GROUPS) {
    const newerIdx = group.findIndex((re) => re.test(newer))
    const olderIdx = group.findIndex((re) => re.test(older))
    if (newerIdx !== -1 && olderIdx !== -1 && newerIdx !== olderIdx) {
      return true
    }
  }
  for (const slotRe of EXCLUSIVE_SLOT_PATTERNS) {
    if (slotRe.test(newer) && slotRe.test(older)) {
      return true
    }
  }
  return false
}

export function selectDirectMemories(
  memory: AccountMemory,
  latest: string,
  projectId?: string | null,
  options?: { complexity?: "low" | "medium" | "high" }
) {
  const trimmed = latest.trim()
  if (
    TRIVIAL_NO_MEMORY.test(trimmed) ||
    PURE_MATH_NO_MEMORY.test(trimmed)
  ) {
    return []
  }

  const isMetaQuery = META_MEMORY_QUERY.test(trimmed)
  const query = tokenizeMemory(latest.slice(0, 4000))
  const queryConcepts = conceptsOf(query)
  const rawItems = (Array.isArray(memory.items) ? memory.items : [])
    .filter(
      (item) =>
        item &&
        (item.project_id === null || (projectId && item.project_id === projectId)) &&
        typeof item.text === "string"
    )
    .map((item, idx) => ({
      text: item.text.replace(/\s+/g, " ").trim().slice(0, 140),
      isProject: Boolean(projectId && item.project_id === projectId),
      order: idx,
    }))
    .filter(({ text }) => Boolean(text))

  // Iterate newest-first so contradictions and near-duplicates keep the freshest entry.
  const kept: Array<{
    text: string
    tokens: Set<string>
    score: number
    order: number
  }> = []

  for (const item of [...rawItems].reverse()) {
    const tokens = tokenizeMemory(item.text)
    if (
      kept.some(
        (existing) =>
          existing.text.toLowerCase() === item.text.toLowerCase() ||
          (!hasDistinctNumbers(existing.text, item.text) &&
            tokens.size >= 4 &&
            jaccardOverlap(existing.tokens, tokens) >= 0.6) ||
          contradicts(existing.text, item.text)
      )
    ) {
      continue
    }
    let overlap = 0
    for (const w of tokens) if (query.has(w)) overlap += 1
    let semanticMatches = 0
    for (const c of conceptsOf(tokens)) if (queryConcepts.has(c)) semanticMatches += 1
    const standingBoost = STANDING_PREFERENCE.test(item.text) ? 0.5 : 0
    const preferenceBoost = RESPONSE_PREFERENCE.test(item.text) ? 1.5 : 0
    const projectBoost = item.isProject ? 2 : 0
    const metaBoost = isMetaQuery ? 1 : 0
    kept.push({
      text: item.text,
      tokens,
      score:
        overlap +
        semanticMatches * 0.65 +
        standingBoost +
        preferenceBoost +
        projectBoost +
        metaBoost,
      order: item.order,
    })
  }

  // Dynamic memory budget: expand on complex, meta recall, or project-scoped turns.
  const isComplex =
    isMetaQuery ||
    options?.complexity === "high" ||
    Boolean(projectId) ||
    latest.length > 180 ||
    queryConcepts.size >= 2
  const budget = isMetaQuery ? 8 : isComplex ? 6 : 4

  return kept
    // A memory with no lexical overlap, no shared concept, no standing
    // preference and no project scope is unrelated to this turn. Injecting it
    // only costs tokens and risks pulling the answer off-subject.
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.order - a.order)
    .slice(0, budget)
    .map(({ text }) => text)
}

/** Merge server and local memories into a single deduplicated, contradiction-resolved list. */
export function mergeAndSelectMemories(
  serverNotes: string[],
  localNotes: string[],
  latest: string,
  options?: {
    projectId?: string | null
    complexity?: "low" | "medium" | "high"
  }
): string[] {
  const combined = [...serverNotes, ...localNotes].filter(Boolean)
  if (combined.length === 0) return []
  return selectDirectMemories(
    {
      enabled: true,
      history_enabled: true,
      items: combined.map((text, idx) => ({
        id: `merged-${idx}`,
        text,
        project_id: options?.projectId ?? null,
      })),
    },
    latest,
    options?.projectId,
    { complexity: options?.complexity }
  )
}

/** The adaptive profile lives beside memory in the private web worker. */
export function requestProfile(
  request: Request,
  token: string,
  { resource = "profile", path = "", method = "GET", body, timeout = 8000 }: {
    resource?: "profile" | "about"
    path?: "" | "/lines" | `/lines/${string}`
    method?: "GET" | "PATCH" | "POST" | "PUT" | "DELETE"
    body?: string
    timeout?: number
  } = {}
) {
  const { device } = deviceId(request)
  return webFetch(`/api/${resource}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      Cookie: `orlon_device=${device}; ${SESSION_COOKIE}=${encodeURIComponent(token)}`,
      "X-Orlon-Client": "web",
      "User-Agent": "Orlon-Web",
    },
    body,
    cache: "no-store",
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeout)]),
  })
}
