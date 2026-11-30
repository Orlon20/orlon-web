/**
 * Stage timing for a chat request.
 *
 * A request is a chain of short, deterministic stages (parse, route, prompt)
 * and a few slow ones (auth, memory, the model). Without marks, a slow answer
 * cannot be attributed, and an optimisation cannot be shown to have worked.
 * This records named marks and renders them as a `Server-Timing` header, so
 * the browser's network panel and any curl both show where the time went.
 *
 * Cheap by design: one `performance.now()` per mark, no allocation until the
 * header is asked for.
 */

export type TimingMark = { name: string; start: number; end: number }

export type Timer = {
  /** Start a named stage; the returned function ends it. */
  stage: (name: string) => () => void
  /** Record an already-measured duration. */
  add: (name: string, ms: number) => void
  /** Total time since the timer was created. */
  total: () => number
  /** `Server-Timing` header value, or "" when nothing was recorded. */
  header: () => string
  marks: () => TimingMark[]
}

const now = () =>
  typeof performance !== "undefined" ? performance.now() : Date.now()

export function createTimer(): Timer {
  const origin = now()
  const marks: TimingMark[] = []

  const add = (name: string, ms: number) => {
    if (!Number.isFinite(ms) || ms < 0) return
    const end = now()
    marks.push({ name, start: end - ms, end })
  }

  return {
    stage(name) {
      const start = now()
      let done = false
      return () => {
        if (done) return
        done = true
        marks.push({ name, start, end: now() })
      }
    },
    add,
    total: () => now() - origin,
    marks: () => marks.slice(),
    header() {
      if (!marks.length) return ""
      return marks
        .map((m) => `${m.name.replace(/[^a-z0-9_-]/gi, "_")};dur=${(m.end - m.start).toFixed(1)}`)
        .join(", ")
    },
  }
}

/** Header value from a finished timer, plus the total as a trailing `total`. */
export function serverTimingHeader(timer: Timer): string {
  const parts = timer.header()
  const total = `total;dur=${timer.total().toFixed(1)}`
  return parts ? `${parts}, ${total}` : total
}
