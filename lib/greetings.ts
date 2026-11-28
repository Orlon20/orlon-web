/**
 * The homepage greeting library and its rotation.
 *
 * A greeting is chosen on the server for a real document load. Client-side
 * visits to `/` reuse the cookie's current index, so New chat, the back button
 * and tab switches never shuffle the words under the person. The server reads
 * a small history cookie and a timezone-offset cookie, both written after the
 * first paint, so the same greeting renders on the server and the client.
 */

export type GreetingMode =
  | "general"
  | "writing"
  | "code"
  | "research"
  | "creative"

type TimeBucket = "morning" | "afternoon" | "evening" | "late"

type GreetingEntry = {
  text: string
  /** Most greetings have no time tag and can appear at any hour. */
  time?: TimeBucket
  mode?: Exclude<GreetingMode, "general">
  /** Has a `{name}` slot. Used only when a real first name is available. */
  personal?: boolean
  /** Kept for a first visit; not shown to a returning person. */
  newUser?: boolean
}

const ENTRIES: readonly GreetingEntry[] = [
  { text: "What are we exploring today?" },
  { text: "What's on your mind?" },
  { text: "Where should we start?" },
  { text: "What are you curious about?" },
  { text: "What would you like to figure out?" },
  { text: "What's worth exploring?" },
  { text: "What are we building today?" },
  { text: "Every possibility starts somewhere." },
  { text: "Ready when you are." },
  { text: "What's your next idea?" },
  { text: "Something on your mind?" },
  { text: "What would you like to discover?" },
  { text: "What should we think through?" },
  { text: "Where does this begin?" },
  { text: "What are you working on?" },
  { text: "What would you like to make?" },
  { text: "Let's find the shape of it." },
  { text: "What needs a closer look?" },
  { text: "What's the question behind the question?" },
  { text: "What would help right now?" },
  { text: "What are we solving today?" },
  { text: "What's taking up space in your head?" },
  { text: "Start anywhere." },
  { text: "What would you like to understand?" },
  { text: "What's the next step?" },
  { text: "What should we try?" },
  { text: "What are you imagining?" },
  { text: "What's worth your attention?" },
  { text: "What would you like to change?" },
  { text: "Where are we going with this?" },
  { text: "What's the idea you keep coming back to?" },
  { text: "What should we explore first?" },
  { text: "What are you thinking through?" },
  { text: "What would you like to test?" },
  { text: "What's the goal today?" },
  { text: "What should we build from here?" },
  { text: "What's the problem in front of us?" },
  { text: "What would make this clearer?" },
  { text: "What are we making sense of?" },
  { text: "What's the next question?" },
  { text: "What should we look at together?" },
  { text: "What would you like to learn?" },
  { text: "What are we working toward?" },
  { text: "What's the first move?" },
  { text: "What should we open up?" },
  { text: "What do you want to get done?" },
  { text: "What's the thought you're chasing?" },
  { text: "Ready for the next thing." },
  { text: "What's the shape of the problem?" },
  { text: "What would you like to put into words?" },
  { text: "Where should we dig in?" },
  { text: "What's on the agenda?" },
  { text: "What should we figure out first?" },
  { text: "What are you planning?" },
  { text: "What needs a fresh angle?" },
  { text: "What would you like to map out?" },
  { text: "What's the idea?" },
  { text: "What are we thinking about?" },
  { text: "What's the next thing to try?" },
  { text: "What should we make of this?" },
  { text: "Where would you like to look?" },
  { text: "What are you considering?" },
  { text: "What deserves more thought?" },
  { text: "What would you like to sort out?" },
  { text: "What's the detail that matters?" },
  { text: "What should we refine?" },
  { text: "What's still unclear?" },
  { text: "What would you like to try next?" },
  { text: "What's the best place to start?" },
  { text: "What do you want to understand better?" },
  { text: "What should we put to work?" },
  { text: "What's the idea worth testing?" },
  { text: "What's the next useful question?" },
  { text: "Where should we focus?" },
  { text: "What's the part that needs attention?" },
  { text: "What should we explore together?" },

  { text: "Morning. What are we working on?", time: "morning" },
  { text: "A new morning. Where should we start?", time: "morning" },
  { text: "What would you like to make today?", time: "morning" },
  { text: "Morning. What's on your mind?", time: "morning" },
  { text: "The day is ahead. What should we begin?", time: "morning" },

  { text: "Afternoon. What's worth exploring?", time: "afternoon" },
  { text: "What are we building this afternoon?", time: "afternoon" },
  {
    text: "What would you like to figure out this afternoon?",
    time: "afternoon",
  },
  { text: "The day is still open. Where should we start?", time: "afternoon" },
  { text: "Afternoon. What needs your attention?", time: "afternoon" },

  { text: "Evening. What's on your mind?", time: "evening" },
  { text: "A quiet evening. What should we explore?", time: "evening" },
  { text: "What would you like to figure out tonight?", time: "evening" },
  { text: "What are we thinking through this evening?", time: "evening" },
  { text: "The day is winding down. What should we finish?", time: "evening" },

  { text: "Still up? What are we working on?", time: "late" },
  { text: "A late one. What's on your mind?", time: "late" },
  { text: "What are you thinking about tonight?", time: "late" },
  {
    text: "What would you like to finish before the day ends?",
    time: "late",
  },
  { text: "The night is quiet. Where should we start?", time: "late" },

  { text: "What would you like to write?", mode: "writing" },
  { text: "What are we putting into words?", mode: "writing" },
  { text: "What's the piece you're working on?", mode: "writing" },
  { text: "Where should the writing start?", mode: "writing" },
  { text: "What needs a good edit?", mode: "writing" },

  { text: "What are we building?", mode: "code" },
  { text: "What needs to work?", mode: "code" },
  { text: "What are you shipping next?", mode: "code" },
  { text: "What should we build first?", mode: "code" },
  { text: "What's the bug worth chasing?", mode: "code" },

  { text: "What would you like to look into?", mode: "research" },
  { text: "What's worth digging into?", mode: "research" },
  { text: "What question are we answering?", mode: "research" },
  { text: "Where should the research begin?", mode: "research" },
  { text: "What needs a closer read?", mode: "research" },

  { text: "What would you like to bring to life?", mode: "creative" },
  { text: "What should we create today?", mode: "creative" },
  { text: "What's the idea you want to see?", mode: "creative" },
  { text: "What are we making next?", mode: "creative" },
  { text: "What should we sketch out?", mode: "creative" },

  { text: "What are we exploring today, {name}?", personal: true },
  { text: "Where should we start, {name}?", personal: true },
  { text: "What's on your mind, {name}?", personal: true },
  { text: "Ready when you are, {name}.", personal: true },
  { text: "What would you like to make today, {name}?", personal: true },

  { text: "Welcome. What would you like to explore?", newUser: true },
  { text: "A fresh start. Where should we begin?", newUser: true },
  { text: "Good to have you here. What are we working on?", newUser: true },
]

export const GREETING_LIBRARY = ENTRIES
export const GREETINGS = ENTRIES.map((entry) => entry.text)
export const DEFAULT_GREETING = GREETINGS[0]

/** Stores the index of the greeting currently on screen. */
export const GREETING_COOKIE = "orlon_greeting"
/** The most recent indices, so a refresh does not repeat itself. */
export const GREETING_HISTORY_COOKIE = "orlon_greeting_history"
/** Minutes east of UTC, written by the browser after the first paint. */
export const GREETING_OFFSET_COOKIE = "orlon_tz_offset"
/** The suggestion category last used, so a greeting can meet the work. */
export const GREETING_MODE_COOKIE = "orlon_greeting_mode"

/** Suggestion category labels mapped to the greeting's mode. */
const MODE_BY_CATEGORY: Record<string, Exclude<GreetingMode, "general">> = {
  Writing: "writing",
  Code: "code",
  Research: "research",
  "Create image": "creative",
}

const HISTORY_LIMIT = 12
const MODES = new Set<GreetingMode>([
  "general",
  "writing",
  "code",
  "research",
  "creative",
])

function parseIndex(value: string | undefined): number | null {
  const index = Number(value)
  return Number.isInteger(index) && index >= 0 && index < ENTRIES.length
    ? index
    : null
}

function parseHistory(value: string | undefined): number[] {
  if (!value) return []
  return [
    ...new Set(
      value
        .split(",")
        .map(Number)
        .filter(
          (index) =>
            Number.isInteger(index) && index >= 0 && index < ENTRIES.length
        )
    ),
  ].slice(-HISTORY_LIMIT)
}

function timeBucket(offsetMinutes: number | null): TimeBucket | null {
  if (offsetMinutes === null || !Number.isFinite(offsetMinutes)) return null
  const hour = new Date(Date.now() + offsetMinutes * 60_000).getUTCHours()
  if (hour >= 5 && hour < 12) return "morning"
  if (hour >= 12 && hour < 18) return "afternoon"
  if (hour >= 18 && hour < 23) return "evening"
  return "late"
}

function cleanFirstName(name: string | null | undefined): string {
  if (!name) return ""
  return (
    name
      .trim()
      .split(/\s+/)[0]
      ?.replace(/[^\p{L}\p{N}'-]/gu, "")
      .slice(0, 24) || ""
  )
}

function render(entry: GreetingEntry, name: string) {
  return entry.personal && name
    ? entry.text.replace("{name}", name)
    : entry.text
}

function modeOf(value: string | undefined): GreetingMode {
  return value && MODES.has(value as GreetingMode)
    ? (value as GreetingMode)
    : "general"
}

export type GreetingOptions = {
  previousIndex?: string
  history?: string
  /**
   * RSC navigation (New chat, back, a tab switch) keeps the greeting that is
   * already on screen. Only a real document load rotates it.
   */
  clientNavigation?: boolean
  /** Minutes east of UTC. Missing on the very first visit. */
  offsetMinutes?: number | null
  mode?: string
  name?: string | null
  /** Injectable for deterministic tests. */
  random?: () => number
}

/**
 * Pick the greeting for a visit. Never returns a recent greeting when another
 * eligible one exists, and never personalizes without a real name.
 */
export function greetingForVisit(options: GreetingOptions = {}): string {
  const current = parseIndex(options.previousIndex)
  const name = cleanFirstName(options.name)
  const mode = modeOf(options.mode)
  const history = parseHistory(options.history)
  const eligible = ENTRIES.map((entry, index) => ({ entry, index })).filter(
    ({ entry }) => {
      if (entry.personal && !name) return false
      if (entry.newUser && history.length > 0) return false
      if (
        entry.time &&
        entry.time !== timeBucket(options.offsetMinutes ?? null)
      )
        return false
      if (entry.mode && entry.mode !== mode) return false
      return true
    }
  )

  if (options.clientNavigation && current !== null) {
    const entry = ENTRIES[current]
    // Signing out drops the name; never show a greeting with a `{name}` slot.
    if (!entry.personal || name) return render(entry, name)
  }

  const fresh = eligible.filter(
    ({ entry, index }) =>
      !history.includes(index) &&
      index !== current &&
      !(entry.newUser && history.length > 0)
  )
  let pool = fresh.length > 0 ? fresh : eligible
  const random = options.random ?? Math.random
  // When the last thing someone worked on is known, occasionally meet them
  // where they left off. Most greetings still stay general.
  if (mode !== "general" && random() < 0.35) {
    const modePool = pool.filter(({ entry }) => entry.mode === mode)
    if (modePool.length > 0) pool = modePool
  }
  if (pool.length === 0) return DEFAULT_GREETING
  const pick =
    pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]
  return render(pick.entry, name)
}

function readCookie(name: string): string {
  if (typeof document === "undefined") return ""
  const part = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`))
  return part ? decodeURIComponent(part.slice(name.length + 1)) : ""
}

/** Remember the greeting on screen and add it to the short local history. */
export function rememberGreeting(greeting: string, name?: string | null): void {
  if (typeof document === "undefined") return
  const shown = cleanFirstName(name)
  const index = ENTRIES.findIndex(
    (entry) =>
      render(entry, shown) === greeting ||
      entry.text === greeting ||
      render(entry, "") === greeting
  )
  if (index < 0) return
  const history = [...parseHistory(readCookie(GREETING_HISTORY_COOKIE)), index]
    .filter((value, position, list) => list.indexOf(value) === position)
    .slice(-HISTORY_LIMIT)
  document.cookie = `${GREETING_COOKIE}=${index}; path=/; max-age=31536000; samesite=lax`
  document.cookie = `${GREETING_HISTORY_COOKIE}=${history.join(",")}; path=/; max-age=31536000; samesite=lax`
}

/**
 * Store the browser's timezone offset after the first paint. The server can
 * then choose a morning, afternoon, evening or late greeting that matches the
 * person's actual hour, without guessing before hydration.
 */
export function rememberTimezone(): void {
  if (typeof document === "undefined") return
  const offset = String(-new Date().getTimezoneOffset())
  if (readCookie(GREETING_OFFSET_COOKIE) === offset) return
  document.cookie = `${GREETING_OFFSET_COOKIE}=${offset}; path=/; max-age=31536000; samesite=lax`
}

/** Remember the suggestion category just chosen, for the next visit. */
export function rememberGreetingMode(category: string): void {
  if (typeof document === "undefined") return
  const mode = MODE_BY_CATEGORY[category]
  if (!mode) return
  document.cookie = `${GREETING_MODE_COOKIE}=${mode}; path=/; max-age=43200; samesite=lax`
}
