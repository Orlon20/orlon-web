/**
 * Assembles the system prompt for one chat turn from the modules in
 * modules.ts. Two parts:
 * - standing: identical for every person and turn (cacheable by providers).
 * - turn: the person's own instructions, the date, and only the specialised
 *   modules this turn needs and the app can actually back.
 *
 * Relevance is decided with cheap pattern checks on the latest message (and
 * which Intelligent UI types the previous answer used, so "make it a bar
 * chart" keeps working). Nothing here enforces anything: validation, account
 * checks, limits and tool permissions live in the app and the backend.
 */
import {
  ATTACHMENTS,
  CORE,
  DISCOVER,
  DISCOVER_LISTINGS,
  DISCOVER_NONE,
  FORMAT,
  IMAGES,
  NO_SEARCH,
  RESEARCH,
  UI_BASE,
  UI_SPECS,
  type UiKind,
} from "./modules"

export type PromptMessage = {
  role?: string
  content?: unknown
  experimental_attachments?: unknown[]
}

export type PromptOptions = {
  messages: PromptMessage[]
  /** The person's custom instructions, if they set any. */
  instructions?: string
  /** True only when this request will actually carry web search. */
  search?: boolean
  /** Time zone from the browser, for "today" and "tonight". */
  timeZone?: string
  now?: Date
  /**
   * Real Discover listings found for this message (numbered facts), "" when
   * a search ran and found none, undefined when no search ran.
   */
  listings?: string
  /** The project this chat belongs to, with its shared instructions. */
  project?: { name: string; instructions: string }
}

export type BuiltPrompt = {
  standing: string
  turn: string
  /** Which conditional modules were included, for logging and tests. */
  modules: string[]
}

const UI_TRIGGERS: Record<UiKind, RegExp> = {
  chart:
    /\b(chart|graph|plot|visuali[sz]e|trend|over time|growth|breakdown|distribution|share of|percentages?|statistics|data)\b/i,
  calculator:
    /\b(calculat\w*|estimate|how much|how many|cost|budget|loan|mortgage|interest|salary|savings?|roi|tip|split|convert|bmi|calories|per (month|year|hour)|compound)\b/i,
  steps:
    /\b(steps?|checklist|to-?do|plan|routine|how (do|can|to)|guide|set ?up|install|prepare|get started|roadmap)\b/i,
  flow: /\b(process|workflow|pipeline|flow ?chart|diagram|architecture|lifecycle|how .* works?)\b/i,
  stats: /\b(stats?|key (figures|numbers|metrics)|kpis?|at a glance|summary of numbers|metrics)\b/i,
  compare:
    /\b(compare|comparison|vs\.?|versus|better|which (one|is|should)|difference between|pros and cons|or the)\b/i,
  timeline:
    /\b(timeline|history of|chronolog\w*|when did|milestones?|schedule|itinerary|over the years)\b/i,
  quiz: /\b(quiz|test me|practi[cs]e (questions?|test)|flashcards?|exam prep|check my understanding)\b/i,
  choices:
    /\b(help me (choose|decide|pick)|not sure (what|which)|which (should|would) (i|you)|what are my options|give me (a few )?options)\b/i,
  // Offered on substantive requests only (see buildSystemPrompt).
  followups: /$^/,
  palette: /\b(colou?rs?|palette|hex|brand(ing)?|theme|design system)\b/i,
  draft:
    /\b(write|draft|compose|reply to|respond to)\b.*\b(email|e-mail|message|letter|post|tweet|announcement|cover (letter|note)|caption|invite|text)\b|\b(email|letter|post|announcement) (to|for|about)\b/i,
  picks:
    /\b(recommend\w*|suggest\w*|best|top \d+|which .* (buy|get)|where (to|should|can) (eat|stay|go|buy)|gift ideas?)\b/i,
}

const DISCOVER_TRIGGER =
  /\b(jobs?|internships?|apprenticeships?|grants?|scholarships?|fellowships?|hackathons?|bootcamps?|competitions?|opportunit(y|ies)|hiring|vacanc(y|ies)|career fairs?|volunteer(ing)?)\b/i

const IMAGE_TRIGGER =
  /^\s*(please\s+|can you\s+|could you\s+)?(draw|paint|sketch|illustrate)\b|\b(draw|paint|sketch|illustrat\w*|render|generate|create|make|design)\b[^.?!\n]{0,40}\b(image|picture|photo|drawing|painting|illustration|logo|icon|wallpaper|poster|art(work)?)\b|\b(image|picture|photo|logo|wallpaper) of\b/i

const UI_BLOCK = /```orlon[-_]?ui\s*\n([\s\S]*?)```/gi

// Looking for opportunities, not just mentioning them: a search verb or
// question shape plus an opportunity word.
const SEEKING =
  /\b(find|show|list|search|look(ing)? for|any|are there|where can i|recommend|suggest|need|want|get me|help me find|apply (to|for)|open|upcoming|good)\b/i

// A repair, a build instruction or a lookup has an obvious next step already:
// adding suggestion chips there is noise, and the instruction block that
// carries them costs about 257 tokens on every such turn.
const TASK_WORD =
  /\b(fix|fixing|debug|refactor|rewrite|re-?write|migrate|install|set ?up|configure|deploy|optimi[sz]e|error|exception|stack ?trace|bug|crash|fails?|failing|broken|not working|doesn't work|won't|write|create|make|build|generate|convert|translate|summari[sz]e|shorten|format)\b/i

/** Whether suggestion chips would help after this message.
 *
 * They help after an answer that opens further questions. They do not help
 * after a repair, a build instruction or a conversion, where the next step is
 * already obvious and the chips only repeat it. The instruction block that
 * carries them costs about 257 tokens, so this is a real saving on every
 * debugging turn rather than a cosmetic one.
 */
export function wantsFollowups(text: string) {
  const t = text.trim()
  if (t.split(/\s+/).length < 8) return false
  if (TASK_WORD.test(t)) return false
  return true
}

/** Whether a message should search Discover for real listings. */
export function wantsListings(text: string) {
  const t = text.slice(0, 1000)
  return DISCOVER_TRIGGER.test(t) && SEEKING.test(t)
}

function textOf(message: PromptMessage | undefined) {
  return typeof message?.content === "string" ? message.content : ""
}

function hasAttachments(message: PromptMessage | undefined) {
  return (
    Array.isArray(message?.experimental_attachments) &&
    message.experimental_attachments.length > 0
  )
}

/** Intelligent UI types the given text used, read from its blocks. */
function usedKinds(text: string): UiKind[] {
  const out: UiKind[] = []
  for (const match of text.matchAll(UI_BLOCK)) {
    const type = /"type"\s*:\s*"(\w+)"/.exec(match[1])?.[1]
    if (type && type in UI_SPECS) out.push(type as UiKind)
  }
  return out
}

// Maths and code questions are answered in text: "show the steps" there
// means working, not a checklist, so process-style pieces are not offered.
const WORKED =
  /\b(solve|simplify|derivative|differentiate|integra(l|te)|prove|equation|factori[sz]e|limit of|evaluate|debug|function|regex|algorithm|code|script|sql|compile)\b|[a-z0-9)]\s*[\^=]\s*[a-z0-9(]/i
const NOT_FOR_WORKED = new Set<UiKind>(["steps", "flow", "stats", "timeline"])

export function selectUiKinds(
  latest: string,
  previousAnswer: string
): UiKind[] {
  const kinds = new Set<UiKind>(usedKinds(previousAnswer))
  const worked = WORKED.test(latest)
  for (const kind of Object.keys(UI_TRIGGERS) as UiKind[]) {
    if (worked && NOT_FOR_WORKED.has(kind)) continue
    if (UI_TRIGGERS[kind].test(latest)) kinds.add(kind)
  }
  return [...kinds]
}

function zoneOf(value: string | undefined) {
  if (!value || value.length > 64) return "UTC"
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value })
    return value
  } catch {
    return "UTC"
  }
}

function today(now: Date, zone: string) {
  const day = now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: zone,
  })
  const time = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zone,
  })
  return `It is ${day.replace(",", "")}, ${time} (${zone}).`
}

export const STANDING = `${CORE}\n\n${FORMAT}`

export function buildSystemPrompt(options: PromptOptions): BuiltPrompt {
  const { messages } = options
  const lastUser = [...messages].reverse().find((m) => m.role === "user")
  const lastUserIndex = lastUser ? messages.lastIndexOf(lastUser) : -1
  const previousAnswer = textOf(
    messages
      .slice(0, Math.max(0, lastUserIndex))
      .reverse()
      .find((m) => m.role === "assistant")
  )
  const latest = textOf(lastUser).slice(0, 4000)

  const parts: string[] = []
  const modules: string[] = []

  const instructions = options.instructions?.trim()
  if (instructions) {
    parts.push(
      `The person's own instructions for how you answer (follow them unless they conflict with honesty or safety):\n${instructions.slice(0, 4000)}`
    )
    modules.push("instructions")
  }

  const projectName = options.project?.name.replace(/\s+/g, " ").trim().slice(0, 80)
  if (projectName) {
    const shared = options.project?.instructions.trim().slice(0, 4000)
    parts.push(
      shared
        ? `This chat is part of the person's project "${projectName}". The project's instructions apply to every chat in it (follow them unless they conflict with honesty or safety; what the person asks in this chat comes first):\n${shared}`
        : `This chat is part of the person's project "${projectName}".`
    )
    modules.push("project")
  }

  parts.push(today(options.now ?? new Date(), zoneOf(options.timeZone)))

  if (options.search) {
    parts.push(RESEARCH)
    modules.push("research")
  } else if (
    /\b(latest|today|tonight|this (week|month|year)|current(ly)?|news|prices?|right now|recent(ly)?|this season)\b/i.test(
      latest
    )
  ) {
    parts.push(NO_SEARCH)
    modules.push("no-search")
  }

  if (hasAttachments(lastUser)) {
    parts.push(ATTACHMENTS)
    modules.push("attachments")
  }

  if (options.listings !== undefined) {
    parts.push(options.listings ? DISCOVER_LISTINGS(options.listings) : DISCOVER_NONE)
    modules.push(options.listings ? "discover-listings" : "discover-none")
  } else if (DISCOVER_TRIGGER.test(latest)) {
    parts.push(DISCOVER)
    modules.push("discover")
  }

  if (IMAGE_TRIGGER.test(latest)) {
    parts.push(IMAGES)
    modules.push("images")
  }

  const kinds = selectUiKinds(latest, previousAnswer)
  // Follow-ups help after an answer that opens further questions, not after
  // "thanks", a quick fact, or a task the person is already in the middle of.
  if (wantsFollowups(latest) && !kinds.includes("followups"))
    kinds.push("followups")
  if (kinds.length) {
    parts.push(
      [UI_BASE, ...kinds.map((k) => `- ${UI_SPECS[k]}`)].join("\n")
    )
    modules.push(...kinds.map((k) => `ui:${k}`))
  }

  return { standing: STANDING, turn: parts.join("\n\n"), modules }
}

/** Rough token count (about four characters a token for English prose). */
export function estimateTokens(text: string) {
  return Math.ceil(text.length / 4)
}
