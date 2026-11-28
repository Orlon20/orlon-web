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
  // No first-person voice: "I'm listening" reads like someone in the room,
  // which is not what a workspace should feel like. "We" stays: it is the
  // work, not a speaker.
  //
  // Every line is a natural, complete thought that still fits one line at
  // 21px on a 360px phone (about 31 characters). Cryptic two-word fragments
  // were worse than the wrap they replaced.
  { text: "What are you working on?" },
  { text: "What's on your mind?" },
  { text: "Where should we start?" },
  { text: "What are you curious about?" },
  { text: "What would you like to try?" },
  { text: "What needs a closer look?" },
  { text: "What are we exploring today?" },  { text: "What are you trying to solve?" },
  { text: "What's the idea you're chasing?" },
  { text: "What are you thinking through?" },
  { text: "What would help right now?" },
  { text: "What should we dig into?" },
  { text: "What are you planning?" },
  { text: "What's the next step?" },
  { text: "What should we figure out?" },  { text: "What should we look at?" },
  { text: "What's worth your attention?" },
  { text: "What would you like to change?" },
  { text: "What's the goal for today?" },
  { text: "What do you want to get done?" },
  { text: "What should we try next?" },
  { text: "What's the problem here?" },
  { text: "What would make this clearer?" },
  { text: "What's still unclear?" },
  { text: "What deserves more thought?" },
  { text: "What should we refine?" },
  { text: "What's the next question?" },
  { text: "What's the first move?" },
  { text: "Where should we focus?" },
  { text: "What's worth a closer look?" },
  { text: "What are we making sense of?" },
  { text: "What would you like to map out?" },
  { text: "What should we open up?" },
  { text: "What's the part that matters?" },
  { text: "Where's the interesting part?" },
  { text: "What are you weighing up?" },
  { text: "What should we put to work?" },
  { text: "What's the real question?" },
  { text: "What are you trying to decide?" },
  { text: "What would you like to test?" },
  { text: "What do you keep circling?" },
  { text: "What should we make of this?" },
  { text: "What needs a fresh angle?" },
  { text: "What's the shape of it?" },
  { text: "Where would you like to look?" },
  { text: "What are you imagining?" },
  { text: "What would you like to learn?" },
  { text: "Start anywhere." },
  { text: "Ready when you are." },
  { text: "Let's find the shape of it." },
  { text: "Take your time." },
  { text: "One thought at a time." },
  { text: "Curiosity is enough to begin." },
  { text: "The first line is the hard part." },
  { text: "Nothing has to be finished." },
  { text: "Unfinished is welcome here." },
  { text: "Questions are welcome here." },
  { text: "Better ideas start messy." },
  { text: "Rough is fine." },
  { text: "Show what you've got so far." },
  { text: "Paste it in and we'll start." },
  { text: "Say it however it comes out." },
  { text: "Describe it badly first." },
  { text: "No plan needed yet." },
  { text: "Start in the middle." },
  { text: "Skip the preamble." },
  { text: "Bring the messy version." },
  { text: "Whatever's on your mind." },
  { text: "Go as deep as you like." },
  { text: "Point at the problem." },
  { text: "Set the scene." },
  { text: "Name the outcome." },
  { text: "Talk it through out loud." },
  { text: "Think out loud." },
  { text: "Let's get into it." },
  { text: "Ready for the next thing." },
  { text: "Nothing's too early to bring." },
  { text: "Every idea starts as a guess." },
    { text: "We'll figure the rest out." },

  { text: "Morning. What's on your mind?", time: "morning" },
  { text: "A new morning. Where to start?", time: "morning" },
  { text: "Morning. What are we doing?", time: "morning" },
  { text: "Early hours, clear head.", time: "morning" },
  { text: "Coffee first, then the hard part.", time: "morning" },
  { text: "What would you like to make?", time: "morning" },

  { text: "Afternoon. What's worth a look?", time: "afternoon" },
  { text: "The day is open. Where to start?", time: "afternoon" },
  { text: "What needs attention today?", time: "afternoon" },
  { text: "Half the day left. What's next?", time: "afternoon" },
  { text: "What are we building today?", time: "afternoon" },

  { text: "Evening. What's on your mind?", time: "evening" },
  { text: "A quiet evening. Where to start?", time: "evening" },
  { text: "Winding down. What's left?", time: "evening" },
  { text: "What would you like to sort out?", time: "evening" },
  { text: "Evening. Good time to think.", time: "evening" },

  { text: "Still up? What are we working on?", time: "late" },
  { text: "A late one. What's on your mind?", time: "late" },
  { text: "The night is quiet. Where to?", time: "late" },
  { text: "What would you like to finish?", time: "late" },

  { text: "What are we writing?", mode: "writing" },
  { text: "What are we putting into words?", mode: "writing" },
  { text: "What are you writing?", mode: "writing" },
  { text: "Where should the writing start?", mode: "writing" },
  { text: "What needs a good edit?", mode: "writing" },

  { text: "What are we building?", mode: "code" },
  { text: "What needs to work?", mode: "code" },
  { text: "What are you shipping next?", mode: "code" },
  { text: "What's the bug worth chasing?", mode: "code" },
  { text: "Paste the error and we'll start.", mode: "code" },

  { text: "What would you like to look into?", mode: "research" },
  { text: "What's worth digging into?", mode: "research" },
  { text: "What question are we answering?", mode: "research" },
  { text: "Where should the research start?", mode: "research" },
  { text: "Name the claim to check.", mode: "research" },

  { text: "What should we bring to life?", mode: "creative" },
  { text: "What should we create today?", mode: "creative" },
  { text: "What's the idea you want to see?", mode: "creative" },
  { text: "What are we making next?", mode: "creative" },
  { text: "What should we sketch out?", mode: "creative" },

  { text: "Where should we start, {name}?", personal: true },
  { text: "What's on your mind, {name}?", personal: true },
  { text: "Ready when you are, {name}.", personal: true },
  { text: "Good to see you, {name}.", personal: true },
  { text: "Welcome back, {name}.", personal: true },

  { text: "Welcome. Where to begin?", newUser: true },
  { text: "A fresh start. Where to begin?", newUser: true },
  { text: "Good to have you here.", newUser: true },
  { text: "First time? Start anywhere.", newUser: true },
  { text: "No setup needed. Just type.", newUser: true },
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
