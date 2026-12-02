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
  // Everyday. These carry the voice: direct, warm, never a persona. No
  // first-person "I'm listening": this is a workspace, not someone in the room.
  { text: "What's on your mind?" },
  { text: "Where should we begin?" },
  { text: "What are we exploring today?" },
  { text: "What can I help you with?" },
  { text: "What are you curious about?" },
  { text: "What would you like to work on?" },
  { text: "Anything you've been wondering about?" },
  { text: "What shall we figure out?" },

  // Creative and intellectual: openers rather than questions.
  { text: "Follow your curiosity." },
  { text: "Start with a question." },
  { text: "What do you want to understand?" },
  { text: "What are you imagining?" },
  { text: "Where will your curiosity take you?" },
  { text: "What are we figuring out today?" },
  { text: "There's more to discover." },
  { text: "What would you like to explore?" },

  // Productive and professional.
  { text: "What are we working on?" },
  { text: "What's next on your list?" },
  { text: "What are we building today?" },
  { text: "Ready when you are." },
  { text: "What would you like to accomplish?" },
  { text: "What can we make today?" },
  { text: "What are we solving?" },
  { text: "What's your next idea?" },

  // Time-based. One per part of the day, so the greeting fits the hour.
  { text: "Good morning. What's on your mind?", time: "morning" },
  { text: "Good afternoon. What are we exploring?", time: "afternoon" },
  { text: "Good evening. Where should we begin?", time: "evening" },
  { text: "Up late? What's on your mind?", time: "late" },

  // Personalised: only used when a real first name is known.
  { text: "Good to see you, {name}.", personal: true },
  { text: "What's on your mind, {name}?", personal: true },
  { text: "Welcome back, {name}.", personal: true },
  { text: "What are we building today, {name}?", personal: true },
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

