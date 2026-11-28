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
  // The home screen's opening line. These are deliberately varied in shape:
  // an invitation, a short statement, a question, a fragment. A wall of
  // questions reads like a form, and the same sentence opening every time
  // stops feeling like a person saying hello.
  { text: "Start anywhere." },
  { text: "I'm listening." },
  { text: "Ask me anything." },
  { text: "Rough is fine." },
  { text: "Think out loud with me." },
  { text: "Begin with a sentence." },
  { text: "Say it however it comes out." },
  { text: "Bring the messy version." },
  { text: "Show me the rough draft." },
  { text: "Two words is enough to start." },
  { text: "Let's find the shape of it." },
  { text: "Pick a thread and pull." },
  { text: "Every idea starts as a guess." },
  { text: "Nothing here has to be finished." },
  { text: "Talk it through out loud." },
  { text: "Half a thought is plenty." },
  { text: "Here's a blank page." },
  { text: "Open with the hard part." },
  { text: "Name the thing that's stuck." },
  { text: "Describe it badly first." },
  { text: "You don't need a plan yet." },
  { text: "Let's make sense of it together." },
  { text: "Better ideas start messy." },
  { text: "Start in the middle." },
  { text: "Tell me the version you'd say aloud." },
  { text: "Bring the question, not the answer." },
  { text: "Skip the preamble." },
  { text: "Whatever's on your mind." },
  { text: "Go ahead, I'll keep up." },
  { text: "Put it in the simplest words." },
  { text: "Nothing's too early to bring here." },
  { text: "Where would you like to begin?" },
  { text: "What's the idea?" },
  { text: "What are we working on?" },
  { text: "What's worth a closer look?" },
  { text: "What should we make of this?" },
  { text: "What's the part you're unsure about?" },
  { text: "What needs untangling?" },
  { text: "What's the question behind the question?" },
  { text: "What would help right now?" },
  { text: "What's taking up space in your head?" },
  { text: "What do you keep coming back to?" },
  { text: "What's the detail that matters?" },
  { text: "Where should we dig in?" },
  { text: "Where does it get interesting?" },
  { text: "Where should we look first?" },
  { text: "Where's the friction?" },
  { text: "Ready when you are." },
  { text: "Ready for the next thing." },
  { text: "Let's get into it." },
  { text: "Take your time." },
  { text: "No rush, no wrong first step." },
  { text: "One thought at a time." },
  { text: "Small question, fine place to start." },
  { text: "We can figure the rest out as we go." },
  { text: "Curiosity is enough to begin." },
  { text: "Curiosity counts as a plan." },
  { text: "The blank page is the easy part." },
  { text: "The first sentence is the hardest." },
  { text: "Show me what you've got so far." },
  { text: "Paste it in and we'll work from there." },
  { text: "Give me the context, I'll take it from here." },
  { text: "Say the thing you're circling." },
  { text: "Unfinished is welcome here." },
  { text: "Questions are welcome here." },
  { text: "Silly questions welcome." },
  { text: "I'll follow your lead." },
  { text: "Point me at it." },
  { text: "Set the scene." },
  { text: "Tell me the goal." },
  { text: "Name the outcome." },
  { text: "What are we solving?" },
  { text: "What's the first move?" },
  { text: "What would you like to try?" },
  { text: "What would make this clearer?" },
  { text: "What's still unclear?" },
  { text: "What deserves more thought?" },
  { text: "What should we refine?" },
  { text: "What's the next useful question?" },

  { text: "Morning. What are we working on?", time: "morning" },
  { text: "A new morning. Where should we start?", time: "morning" },
  { text: "Morning light, clean slate.", time: "morning" },
  { text: "The day is ahead. What should we begin?", time: "morning" },
  { text: "Coffee first, then the hard part.", time: "morning" },
  { text: "Early hours, good for thinking.", time: "morning" },
  { text: "Morning. What's on your mind?", time: "morning" },

  { text: "Afternoon. What's worth exploring?", time: "afternoon" },
  { text: "The day is still open. Where should we start?", time: "afternoon" },
  { text: "Midday slump, good time for a new idea.", time: "afternoon" },
  { text: "Afternoon. What needs your attention?", time: "afternoon" },
  { text: "Half the day gone, still time to make something.", time: "afternoon" },
  { text: "What are we building this afternoon?", time: "afternoon" },

  { text: "Evening. What's on your mind?", time: "evening" },
  { text: "A quiet evening. What should we explore?", time: "evening" },
  { text: "The day is winding down. What should we finish?", time: "evening" },
  { text: "Evening. Good time to think it through.", time: "evening" },
  { text: "What would you like to figure out tonight?", time: "evening" },

  { text: "Still up? What are we working on?", time: "late" },
  { text: "A late one. What's on your mind?", time: "late" },
  { text: "The night is quiet. Where should we start?", time: "late" },
  { text: "Late hours, clear thinking.", time: "late" },
  { text: "What would you like to finish before the day ends?", time: "late" },

  { text: "What would you like to write?", mode: "writing" },
  { text: "What are we putting into words?", mode: "writing" },
  { text: "What's the piece you're working on?", mode: "writing" },
  { text: "Where should the writing start?", mode: "writing" },
  { text: "What needs a good edit?", mode: "writing" },
  { text: "Give me the paragraph you're stuck on.", mode: "writing" },

  { text: "What are we building?", mode: "code" },
  { text: "What needs to work?", mode: "code" },
  { text: "What are you shipping next?", mode: "code" },
  { text: "What's the bug worth chasing?", mode: "code" },
  { text: "Show me the error.", mode: "code" },
  { text: "Paste the code, I'll read it.", mode: "code" },

  { text: "What would you like to look into?", mode: "research" },
  { text: "What's worth digging into?", mode: "research" },
  { text: "What question are we answering?", mode: "research" },
  { text: "Where should the research begin?", mode: "research" },
  { text: "What needs a closer read?", mode: "research" },
  { text: "Name the claim you want checked.", mode: "research" },

  { text: "What would you like to bring to life?", mode: "creative" },
  { text: "What should we create today?", mode: "creative" },
  { text: "What's the idea you want to see?", mode: "creative" },
  { text: "What are we making next?", mode: "creative" },
  { text: "What should we sketch out?", mode: "creative" },
  { text: "Describe the picture in your head.", mode: "creative" },

  { text: "Where should we start, {name}?", personal: true },
  { text: "What's on your mind, {name}?", personal: true },
  { text: "Ready when you are, {name}.", personal: true },
  { text: "Good to see you, {name}.", personal: true },
  { text: "Morning, {name}. What are we working on?", personal: true },
  { text: "Welcome back, {name}. Where were we?", personal: true },

  { text: "Welcome. What would you like to explore?", newUser: true },
  { text: "A fresh start. Where should we begin?", newUser: true },
  { text: "Good to have you here.", newUser: true },
  { text: "First time? Start with anything.", newUser: true },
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
