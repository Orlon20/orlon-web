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
  // The home screen's opening line. Every one fits a single line on a phone,
  // which is why they are short: a greeting that wraps to two lines reads as a
  // paragraph, and the composer below it loses the space. They are also varied
  // in shape on purpose — an invitation, a statement, a question, a fragment —
  // because a wall of questions reads like a form.
  { text: "Start anywhere." },
  { text: "Begin anywhere." },
  { text: "I'm listening." },
  { text: "Ask me anything." },
  { text: "Rough is fine." },
  { text: "Think out loud." },
  { text: "Say it badly first." },
  { text: "Bring the messy version." },
  { text: "Two words is plenty." },
  { text: "Let's find the shape." },
  { text: "Pick a thread." },
  { text: "Half a thought is plenty." },
  { text: "Name what's stuck." },
  { text: "Open with the hard part." },
  { text: "No plan needed yet." },
  { text: "Better ideas start messy." },
  { text: "Ideas start as guesses." },
  { text: "Start in the middle." },
  { text: "Skip the preamble." },
  { text: "Whatever's on your mind." },
  { text: "Go ahead, I'll keep up." },
  { text: "Nothing's too early." },
  { text: "Where would you begin?" },
  { text: "What's the idea?" },
  { text: "What are we working on?" },
  { text: "What's worth a look?" },
  { text: "What needs untangling?" },
  { text: "What would help right now?" },
  { text: "What's taking up space?" },
  { text: "What do you keep circling?" },
  { text: "What's the detail?" },
  { text: "Where should we dig in?" },
  { text: "Where's the friction?" },
  { text: "What's the next step?" },
  { text: "What should we try?" },
  { text: "What's the goal today?" },
  { text: "What's the shape of it?" },
  { text: "What's still unclear?" },
  { text: "What needs more thought?" },
  { text: "What should we refine?" },
  { text: "What's the next question?" },
  { text: "Make this clearer how?" },
  { text: "Ready when you are." },
  { text: "Ready for the next thing." },
  { text: "Let's get into it." },
  { text: "Take your time." },
  { text: "One thought at a time." },
  { text: "Curiosity is enough." },
  { text: "The blank page is easy." },
  { text: "The first sentence is hard." },
  { text: "Show me what you've got." },
  { text: "Paste it in." },
  { text: "Say what you're circling." },
  { text: "Unfinished is welcome." },
  { text: "Questions welcome." },
  { text: "I'll follow your lead." },
  { text: "Point me at it." },
  { text: "Set the scene." },
  { text: "Name the outcome." },
  { text: "What are we solving?" },
  { text: "What's the first move?" },
  { text: "What would you try?" },
  { text: "Let's make sense of it." },
  { text: "Where does it get good?" },
  { text: "What's on your mind?" },
  { text: "Where should we start?" },
  { text: "What's worth your time?" },

  { text: "Morning. What's up?", time: "morning" },
  { text: "A new morning.", time: "morning" },
  { text: "Morning. Let's begin.", time: "morning" },
  { text: "Early hours, clear head.", time: "morning" },
  { text: "Coffee first, then this.", time: "morning" },

  { text: "Afternoon. What's next?", time: "afternoon" },
  { text: "The day's still open.", time: "afternoon" },
  { text: "Midday. Let's think.", time: "afternoon" },
  { text: "Half the day left.", time: "afternoon" },

  { text: "Evening. What's up?", time: "evening" },
  { text: "A quiet evening.", time: "evening" },
  { text: "Winding down?", time: "evening" },
  { text: "Evening. Let's finish.", time: "evening" },

  { text: "Still up?", time: "late" },
  { text: "A late one.", time: "late" },
  { text: "The night is quiet.", time: "late" },
  { text: "Before the day ends?", time: "late" },

  { text: "What are we writing?", mode: "writing" },
  { text: "Where should it start?", mode: "writing" },
  { text: "What needs an edit?", mode: "writing" },
  { text: "Give me the paragraph.", mode: "writing" },

  { text: "What are we building?", mode: "code" },
  { text: "What needs to work?", mode: "code" },
  { text: "What's shipping next?", mode: "code" },
  { text: "Show me the error.", mode: "code" },

  { text: "What are we looking into?", mode: "research" },
  { text: "What's worth digging into?", mode: "research" },
  { text: "What's the question?", mode: "research" },
  { text: "Name the claim.", mode: "research" },

  { text: "What should we create?", mode: "creative" },
  { text: "What are we making?", mode: "creative" },
  { text: "What should we sketch?", mode: "creative" },
  { text: "Describe the picture.", mode: "creative" },

  { text: "Where to, {name}?", personal: true },
  { text: "What's on your mind, {name}?", personal: true },
  { text: "Ready when you are, {name}.", personal: true },
  { text: "Good to see you, {name}.", personal: true },
  { text: "Welcome back, {name}.", personal: true },

  { text: "Welcome. Start anywhere.", newUser: true },
  { text: "A fresh start.", newUser: true },
  { text: "Good to have you here.", newUser: true },
  { text: "No setup needed.", newUser: true },
  { text: "First time? Start anywhere.", newUser: true },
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
