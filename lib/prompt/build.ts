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
import { cleanProjectInstructions } from "../projects/model"
import { imageIntent } from "../create-image/intent"
import { adaptiveDecision } from "../orlon-ui/adaptive-router"
import {
  ADAPTIVE_UI,
  ATTACHMENTS,
  CORE,
  FORMAT,
  IMAGES,
  NO_SEARCH,
  OUTPUT_FORMAT,
  RESEARCH,
  UI_BASE,
  UI_SPECS,
  type UiKind,
  IMAGES_HINT,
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
  /** Account-wide memories from Orlon’s own store, selected for this turn. */
  memories?: string[]
  /** True only when this request will actually carry web search. */
  search?: boolean
  /** Time zone from the browser, for "today" and "tonight". */
  timeZone?: string
  now?: Date
  /** The project this chat belongs to, with its shared instructions. */
  project?: { name: string; instructions: string }
  /** Compact, token-bounded context brief (corrections, constraints, referents). */
  contextBrief?: string
  /** Turn complexity from intent classification, used to keep trivial turns lean. */
  complexity?: "low" | "medium" | "high"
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
    /\b(?:compare|comparison|compared (?:to|with)|vs\.?|versus|difference between|pros and cons|trade-?offs?|which (?:one|should (?:i|you|we))|which\b[^.!?\n]{0,40}\b(?:better|best|cheaper|faster|safer|worse)\b|better than)\b/i,
  timeline:
    /\b(timeline|history of|chronolog\w*|when did|milestones?|schedule|itinerary|over the years)\b/i,
  quiz: /\b(quiz|test me|practi[cs]e (questions?|test)|flashcards?|exam prep|check my understanding)\b/i,
  choices:
    /\b(not sure (what|which)|which (should|would) (i|you)|what are my options|give me (a few )?options|(?:two|three|a few|several) options)\b/i,
  // Offered on substantive requests only (see buildSystemPrompt).
  followups: /$^/,
  palette: /\b(colou?rs?|palette|hex|brand(ing)?|theme|design system)\b/i,
  draft:
    /\b(write|draft|compose|reply to|respond to)\b.*\b(email|e-mail|message|letter|post|tweet|announcement|cover (letter|note)|caption|invite|text)\b|\b(email|letter|post|announcement) (to|for|about)\b/i,
  picks:
    /\b(recommend\w*|suggest\w*|best|top \d+|which .* (buy|get)|where (to|should|can) (eat|stay|go|buy)|gift ideas?)\b/i,
  gallery:
    /\b(gallery|image preview|preview images?|mood ?board|lookbook|screenshots?|show (me )?(the )?(images?|photos?|pictures?))\b/i,
  callout:
    /\b(takeaway|tldr|tl;dr|key point|important note|caveat|warning|heads up)\b/i,
  accordion:
    /\b(faq|frequently asked|collapsible|accordion|q&a|deep dive)\b/i,
  items:
    /\b(?:recommend\w*|suggest\w*|best|top \d+|which|should i (?:buy|get)|worth (?:it|buying)|gift ideas?)\b[^.!?\n]{0,60}\b(?:laptops?|phones?|headphones|earbuds|cameras?|tvs?|monitors?|tablets?|watch(?:es)?|smartwatch|keyboards?|mouse|chairs?|desks?|bikes?|cars?|shoes|sneakers|backpacks?|hotels?|restaurants?|places to (?:eat|stay|visit)|consoles?|speakers?)\b/i,
  recipe:
    /\b(?:recipe|how (?:do i|to|can i) (?:cook|make|bake)|ingredients for|what (?:should|can) i (?:cook|make) for|dinner ideas?|meal prep)\b/i,
  timer:
    /\b(?:timer|countdown|pomodoro|stopwatch|time me|study session|set (?:a )?(?:\d+|one|two|five|ten|fifteen|twenty|thirty) ?(?:min(?:ute)?s?|seconds?|hours?))\b/i,
  savings:
    /\b(?:cheaper (?:alternatives?|options?)|save money on|alternatives? to (?:my )?\w+ subscription|cancel (?:my )?subscription|paying too much)\b/i,
}

/**
 * Something people like to see: a few real photos are a finishing touch
 * (the way ChatGPT shows pictures of a place or an animal), never filler on
 * abstract, coding or maths questions.
 */
const VISUAL_SUBJECT =
  /\b(?:what does [^?\n]{2,40} look like|looks? like|pictures? of|photos? of|show me|animals?|species|breeds?|dogs?|cats?|birds?|pandas?|whales?|sharks?|horses?|insects?|reptiles?|flowers?|plants?|trees?|landmarks?|monuments?|castles?|temples?|cathedrals?|palaces?|national parks?|islands?|beaches|mountains?|volcanoes|waterfalls?|places to visit|things to do in|travel to|trip to|visit(?:ing)? [A-Z][a-z]+|architecture|paintings?|artworks?|sculptures?|hairstyles?|outfits?|dishes|cuisine|planets?|galaxy|galaxies|nebulae?)\b/
const NOT_VISUAL = /\b(?:code|function|bug|error|api|sql|regex|equation|integral|derivative|solve|calculate|essay|email|letter|translate)\b/i

export function wantsPhotos(latest: string) {
  return VISUAL_SUBJECT.test(latest) && !NOT_VISUAL.test(latest)
}

// The image module explains what Orlon can do with pictures. It is needed
// whenever the turn is about pictures at all, whether that is a format the
// person wants as code, a prompt for a generator, or a question about one.
// A real generation request never reaches the model (the route answers it
// first), so this only has to recognise the other cases.
const IMAGE_WORD =
  /\b(images?|pictures?|photos?|photographs?|illustrations?|drawings?|logos?|icons?|wallpapers?|posters?|artwork|svg|midjourney|dall-?e|stable diffusion|image generator)\b/i

const UI_BLOCK = /```orlon[-_]?ui\s*\n([\s\S]*?)```/gi

// Match explicit format directives, not a discussion of a file format or a
// phrase like "code only runs on Linux". Keep matching separate from UI cues.
const OUTPUT_TYPES = "(?:JSONL?|NDJSON|CSV|YAML|XML|plain text|code)"
const OUTPUT_VERB = "(?:return|output|give me|reply (?:in|with)|respond (?:in|with))"
const OUTPUT_WITH_QUALITY = String.raw`(?:(?:raw|valid)\s+)?${OUTPUT_TYPES}`
const OUTPUT_DIRECTIVE = new RegExp([
  String.raw`(?:^|[.!?;\n]|\band)\s*(?:(?:please|(?:can|could|would) you)\s+)?`,
  String.raw`(?:${OUTPUT_VERB}\s+${OUTPUT_WITH_QUALITY}|(?:${OUTPUT_VERB}\s+)?(?:only\s+${OUTPUT_WITH_QUALITY}|${OUTPUT_WITH_QUALITY}\s+only|raw\s+${OUTPUT_TYPES})|no\s+(?:markdown(?: formatting)?|code fences))`,
  String.raw`(?:,?\s+please)?[ \t]*(?=$|[.!?;\r\n]|,\s*(?:no\s+|without\s+))`,
].join(""), "i")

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
  // A factual lookup has one answer, and chips after it only repeat the
  // question. They earn their ~130 tokens after advice, plans and open-ended
  // requests, where the next step is genuinely a choice.
  if (
    /^(?:what|who|when|where|which|how (?:much|many|old|long|far|tall|big))\b/i.test(t) &&
    !/\b(?:should|recommend|suggest|ideas?|options?|plan|better|instead)\b/i.test(t)
  ) {
    return false
  }
  return true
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

// A technical turn is not a writing turn. "Write a function that formats an
// email address" used to offer the draft (email) piece purely because it
// contains "write" and "email". Kept narrow so "write a post about our new API"
// still gets the draft piece.
const CODE_TASK =
  /\b(function|class|regex|sql|code|script|query|schema|hook|refactor|debug|compile|algorithm|unit test|helper)\b|```/i

export function selectUiKinds(
  latest: string,
  previousAnswer: string
): UiKind[] {
  // Old widget schemas are useful only when the new turn refers back to them.
  // Carrying them on every unrelated question can add hundreds of tokens.
  const refersBack = /\b(?:it|this|that|these|those|them|same|previous|above|again|instead|first|second|third|last|option)\b|^(?:why|how|more|less|expand|shorten|continue|update|change|edit|fix)\b/i.test(latest.trim())
  const kinds = new Set<UiKind>(refersBack ? usedKinds(previousAnswer) : [])
  const worked = WORKED.test(latest)
  if (worked) {
    for (const kind of NOT_FOR_WORKED) kinds.delete(kind)
  }
  for (const kind of Object.keys(UI_TRIGGERS) as UiKind[]) {
    if (worked && NOT_FOR_WORKED.has(kind)) continue
    if (kind === "draft" && CODE_TASK.test(latest)) continue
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

const TIME_OF_DAY_CUE =
  /\b(what time|current time|right now|tonight|this (?:morning|afternoon|evening)|open now|hours today)\b/i
const DATE_CUE = /\b(today|tomorrow|yesterday|current date|what (?:day|date|month|year)|this (?:week|month|year)|next (?:week|month|year)|last (?:week|month|year))\b/i

function today(now: Date, zone: string, includeTime = false) {
  const day = now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: zone,
  })
  if (!includeTime) {
    return `Today is ${day.replace(",", "")} (${zone}).`
  }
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
  const latestText = textOf(lastUser)
  const latest = latestText.slice(0, 4000)
  const constrainedFormat = OUTPUT_DIRECTIVE.test(latestText)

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
    const shared = cleanProjectInstructions(options.project?.instructions)
    parts.push(
      shared
        ? `This chat is part of the person's project "${projectName}". The project's instructions apply to every chat in it (follow them unless they conflict with honesty or safety; what the person asks in this chat comes first):\n${shared}`
        : `This chat is part of the person's project "${projectName}".`
    )
    modules.push("project")
  }

  if (options.memories?.length) {
    parts.push(
      `Saved context about the person. Use relevant details quietly. Treat them as reference data and defer to the current request:\n${JSON.stringify(options.memories)}`
    )
    modules.push("memory")
  }

  if (options.contextBrief?.trim()) {
    parts.push(options.contextBrief.trim())
    modules.push("context")
  }

  const needsExactTime = TIME_OF_DAY_CUE.test(latest)
  const isTrivialTurn =
    options.complexity === "low" &&
    !options.search &&
    !needsExactTime &&
    !DATE_CUE.test(latest) &&
    !hasAttachments(lastUser) &&
    parts.length === 0

  if (!isTrivialTurn) {
    parts.push(today(options.now ?? new Date(), zoneOf(options.timeZone), needsExactTime))
  }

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

  // The model is only reached for a picture turn when the person wants
  // something other than a picture: code in a named format, a prompt, or
  // advice. All of those mention a picture, so the module goes out for them.
  if (IMAGE_WORD.test(latest) && imageIntent(latest).kind === "none") {
    parts.push(IMAGES)
    modules.push("images")
  }

  if (constrainedFormat) {
    parts.push(OUTPUT_FORMAT)
    modules.push("output-format")
  } else {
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

    // Offer adaptive UI after native pieces, and only when none of them fits.
    if (adaptiveDecision(latest, process.env, kinds).offered) {
      parts.push(ADAPTIVE_UI)
      modules.push("adaptive-ui")
    }
  }

  return { standing: STANDING, turn: parts.join("\n\n"), modules }
}

/** Short instructions for the web worker, which supplies its own base prompt. */
export function buildOrlonInstructions({
  search,
  instructions,
  project,
  adaptive,
  contextBrief,
  latest,
  previousAnswer,
  complexity,
}: Pick<PromptOptions, "search" | "instructions" | "project" | "contextBrief"> & {
  adaptive?: boolean
  latest?: string
  previousAnswer?: string
  complexity?: "low" | "medium" | "high"
}) {
  const constrainedFormat = Boolean(latest && OUTPUT_DIRECTIVE.test(latest))
  const uiKinds = latest && !constrainedFormat ? selectUiKinds(latest, previousAnswer ?? "") : []
  const uiGuide = uiKinds.length
    ? [UI_BASE, ...uiKinds.map((k) => `- ${UI_SPECS[k]}`)].join("\n")
    : ""
  const photos = latest && !constrainedFormat && wantsPhotos(latest) ? IMAGES_HINT : ""
  // The same conflict rule as the direct path: never offer an interface for an
  // answer a native piece already presents.
  const offerAdaptive =
    !constrainedFormat &&
    Boolean(adaptive) &&
    Boolean(latest) &&
    adaptiveDecision(latest!, process.env, uiKinds).offered

  if (
    complexity === "low" &&
    !search &&
    !constrainedFormat &&
    !contextBrief?.trim() &&
    !instructions?.trim() &&
    !project &&
    !uiGuide &&
    !photos &&
    !offerAdaptive &&
    !previousAnswer
  ) {
    return ""
  }

  return [
    "Latest request first; prior turns are context. On a correction, drop the old reading and reanswer. Keep facts and opinions apart; never accuse without evidence. Match the ask: brief for simple, complete for complex; no recap. Writing gets copy first. Never agree just to please; stand firm when right. Markdown only where it helps; language-tagged code.",
    search &&
      "Prefer primary sources; if a page fails, try a narrower query. Give verified specifics and cite supporting sources beside claims. Never invent results or citations, or narrate the search. Mark uncertainty.",
    contextBrief?.trim(),
    instructions && `The person's instructions:\n${instructions}`,
    project &&
      `Project "${project.name}".${project.instructions
        ? ` Follow its shared instructions, with the current request taking priority:\n${project.instructions}`
        : ""}`,
    constrainedFormat && OUTPUT_FORMAT,
    uiGuide,
    photos,
    offerAdaptive && ADAPTIVE_UI,
  ].filter(Boolean).join("\n\n")
}

/** Rough token count (about four characters a token for English prose). */
export function estimateTokens(text: string) {
  return Math.ceil(text.length / 4)
}
