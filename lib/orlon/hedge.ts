/**
 * First-words hedge for chat replies.
 *
 * A healthy reply starts writing in one to two seconds, but now and then the
 * model behind the main route goes quiet for fifteen seconds or more before
 * its first word. Waiting that out breaks the promise that Orlon starts
 * answering within five seconds. So: if the main reply has not written any
 * text by `afterMs`, a backup reply is started alongside it, and whichever
 * writes text first is the one the person sees. The other is cancelled.
 *
 * Both replies are AI SDK data streams (`TYPE:JSON` lines). Lines before the
 * first text (annotations: the turn, activity steps) are held back per
 * source and released only for the winner, so the page never mixes two turns.
 * A backup that fails or ends without text never wins; the main reply simply
 * carries on.
 */

export type HedgeOutcome = "primary" | "backup"

/**
 * How long a plain chat reply may stay silent before the backup starts.
 * Healthy replies write their first word in 1 to 2 seconds; the backup
 * usually needs about one more, so a stall still shows text within five.
 */
export const FIRST_WORDS_HEDGE_MS = 2000

/**
 * The model the backup asks. Stalls on Auto are correlated (a second Auto
 * request tends to land on the same slow provider), so Auto's backup is a
 * fast model on separate infrastructure that every account, guests included,
 * may use. A model the person chose explicitly is respected: its backup is a
 * second request to the same model.
 */
export const AUTO_BACKUP_MODEL = "cloudflare/@cf/zai-org/glm-4.7-flash"

export function hedgeBackupModel(model: string) {
  return model === "orlon/auto" ? AUTO_BACKUP_MODEL : model
}

/** The main route's turn ids from its held annotation lines, for cleanup. */
export function abandonedTurnOf(
  held: readonly string[]
): { conversationId: string; userMessageId: string } | null {
  for (const line of held) {
    if (!line.startsWith("8:")) continue
    try {
      const parts = JSON.parse(line.slice(2)) as unknown
      for (const part of Array.isArray(parts) ? parts : []) {
        const p = part as Record<string, unknown> | null
        if (
          p?.type === "orlon-turn" &&
          typeof p.conversationId === "string" &&
          typeof p.userMessageId === "string" &&
          p.conversationId &&
          p.userMessageId
        )
          return { conversationId: p.conversationId, userMessageId: p.userMessageId }
      }
    } catch {
      /* not an annotation line */
    }
  }
  return null
}

/**
 * Once a searched turn starts writing its answer, how long it may stay silent.
 * Looking things up is real work, so that time isn't counted here.
 */
export const SEARCHED_WRITING_HEDGE_MS = 1500
/**
 * A searched turn that hasn't even started writing by now has stalled. Its
 * progress is on screen meanwhile, and a backup that starts before the search
 * has found anything can only say that it couldn't check.
 */
export const SEARCHED_HEDGE_MS = 10_000

/** The steps on a line that holds nothing but activity, else null. */
function stepsOn(line: string): Record<string, unknown>[] | null {
  if (!line.startsWith("8:")) return null
  try {
    const parts = JSON.parse(line.slice(2)) as unknown
    if (!Array.isArray(parts) || !parts.length) return null
    const steps = parts.map((part) =>
      part?.type === "orlon-activity" && part.step && typeof part.step === "object"
        ? (part.step as Record<string, unknown>)
        : null
    )
    return steps.every(Boolean) ? (steps as Record<string, unknown>[]) : null
  } catch {
    return null
  }
}

/** True for a line that only says what is being looked up. */
export function isLookupProgress(line: string) {
  return stepsOn(line)?.every((step) => step.phase !== "generation") ?? false
}

/**
 * Lines that close the lookups still shown as running, for when the backup
 * takes over: done when something had been found, stopped when not.
 */
export function closeLookups(shown: readonly string[], found: boolean): string[] {
  const open = new Map<unknown, Record<string, unknown>>()
  for (const line of shown)
    for (const step of stepsOn(line) ?? [])
      if (step.state === "active") open.set(step.id, step)
      else open.delete(step.id)
  if (!open.size) return []
  const state = found ? "completed" : "cancelled"
  return [
    `8:${JSON.stringify([...open.values()].map(({ id, phase }) => ({ type: "orlon-activity", step: { id, phase, state } })))}`,
  ]
}

/** True for the activity line that says the answer itself is being written. */
export function startsWriting(line: string) {
  if (!line.startsWith("8:")) return false
  try {
    const parts = JSON.parse(line.slice(2)) as unknown
    return (
      Array.isArray(parts) &&
      parts.some((part) => {
        const step = (part as { step?: { phase?: unknown; state?: unknown } } | null)?.step
        return step?.phase === "generation" && step.state === "active"
      })
    )
  } catch {
    return false
  }
}

type Source = {
  reader: ReadableStreamDefaultReader<Uint8Array>
  decoder: TextDecoder
  held: string[]
  partial: string
  done: boolean
  texted: boolean
}

const TEXT_PART = /^0:/

function source(response: Response): Source | null {
  if (!response.ok || !response.body) return null
  return {
    reader: response.body.getReader(),
    decoder: new TextDecoder(),
    held: [],
    partial: "",
    done: false,
    texted: false,
  }
}

/** Reads one chunk into complete lines; true once a text line was seen. */
async function pull(src: Source): Promise<boolean> {
  const { value, done } = await src.reader.read()
  if (done) {
    src.done = true
    if (src.partial) {
      src.held.push(src.partial)
      if (TEXT_PART.test(src.partial)) src.texted = true
      src.partial = ""
    }
    return src.texted
  }
  src.partial += src.decoder.decode(value, { stream: true })
  let nl: number
  while ((nl = src.partial.indexOf("\n")) >= 0) {
    const line = src.partial.slice(0, nl)
    src.partial = src.partial.slice(nl + 1)
    src.held.push(line)
    if (TEXT_PART.test(line)) src.texted = true
  }
  return src.texted
}

const drop = (src: Source | null) => void src?.reader.cancel().catch(() => {})

/**
 * Returns the reply the person should see. `primary` is the response that
 * already arrived; `startBackup` is called at most once, only if the primary
 * is still silent after `afterMs`, or `writing.afterMs` after a line that
 * `writing.seen` recognises, whichever comes first. It is given the main
 * reply's lines so far. The main reply keeps racing the whole time, including
 * while the backup is still connecting. `onOutcome` reports which one won, so
 * the caller can clean up after the loser (for example, trim its saved turn).
 */
export function hedgeFirstText({
  primary,
  startBackup,
  afterMs,
  writing,
  progress,
  signal,
  onOutcome,
  headers,
}: {
  primary: Response
  startBackup: (primaryHeld: readonly string[]) => Promise<Response | null>
  afterMs: number
  writing?: { seen: (line: string) => boolean; afterMs: number }
  /**
   * Main reply lines to show at once instead of holding back, and the lines
   * that finish them off if the backup is the one that answers.
   */
  progress?: {
    show: (line: string) => boolean
    close: (shown: readonly string[], primaryHeld: readonly string[]) => string[]
  }
  signal?: AbortSignal
  onOutcome?: (outcome: HedgeOutcome, primaryHeld: readonly string[]) => void
  headers?: HeadersInit
}): Response {
  const main = source(primary)
  if (!main) return primary
  const encoder = new TextEncoder()
  let backup: Source | null = null
  let closed = false
  const shown: string[] = []
  let showNow: (line: string) => void = () => {}
  let timer: ReturnType<typeof setTimeout> | undefined
  let writingTimer: ReturnType<typeof setTimeout> | undefined
  const stopTimers = () => {
    clearTimeout(timer)
    clearTimeout(writingTimer)
  }
  const dropAll = () => {
    closed = true
    stopTimers()
    drop(main)
    drop(backup)
  }

  /** Resolves with whichever source writes text first. */
  const race = () =>
    new Promise<Source>((resolve, reject) => {
      let decided = false
      let backupPending = false
      let mainEnded = false
      let mainError: unknown = null
      const win = (src: Source) => {
        if (decided) return
        decided = true
        stopTimers()
        resolve(src)
      }
      // The main reply ended without text and no backup is still trying: pass
      // the main reply's own ending (its error) through.
      const settle = () => {
        if (decided || !mainEnded || backupPending) return
        if (!mainError) return win(main)
        decided = true
        stopTimers()
        reject(mainError)
      }
      signal?.addEventListener(
        "abort",
        () => {
          if (decided) return
          decided = true
          reject(new Error("aborted"))
        },
        { once: true }
      )
      if (signal?.aborted) {
        decided = true
        return reject(new Error("aborted"))
      }

      let started = false
      const launch = async () => {
        if (started || decided || mainEnded) return
        started = true
        stopTimers()
        backupPending = true
        try {
          const response = await startBackup([...main.held])
          const src = response ? source(response) : null
          if (decided || closed) return drop(src)
          backup = src
          while (src && !src.done && !src.texted) await pull(src)
          if (src?.texted) return win(src)
        } catch {
          /* a failed backup never wins */
        }
        backupPending = false
        settle()
      }
      timer = setTimeout(() => void launch(), afterMs)

      void (async () => {
        let checked = 0
        try {
          while (!main.done && !main.texted) {
            await pull(main)
            for (; checked < main.held.length; checked++) {
              const line = main.held[checked]
              if (writing && !writingTimer && writing.seen(line))
                writingTimer = setTimeout(() => void launch(), writing.afterMs)
              if (!decided && progress?.show(line)) {
                shown.push(line)
                showNow(line)
              }
            }
          }
        } catch (error) {
          mainError = error ?? new Error("The reply was interrupted.")
        }
        if (main.texted) return win(main)
        mainEnded = true
        settle()
      })()
    })

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (lines: readonly string[]) => {
        if (lines.length) controller.enqueue(encoder.encode(lines.join("\n") + "\n"))
      }
      const emit = (src: Source) => {
        send(src.held)
        src.held = []
      }
      showNow = (line) => {
        if (!closed) send([line])
      }
      try {
        const winner = await race()
        if (closed) return
        drop(winner === main ? backup : main)
        onOutcome?.(winner === main ? "primary" : "backup", main.held)

        // Release the winner's held lines, then stream the rest through.
        // Progress already on screen is not sent a second time.
        if (winner === main) {
          const sent = new Set(shown)
          main.held = main.held.filter((line) => !sent.has(line))
        } else if (progress && shown.length) send(progress.close(shown, main.held))
        emit(winner)
        while (!winner.done) {
          if (signal?.aborted) throw new Error("aborted")
          await pull(winner)
          if (closed) return
          emit(winner)
        }
        controller.close()
      } catch (error) {
        if (closed) return
        dropAll()
        controller.error(error)
      }
    },
    cancel: dropAll,
  })

  return new Response(body, {
    status: primary.status,
    headers: headers ?? primary.headers,
  })
}

/**
 * Starts `attempts` one after another, each `staggerMs` after the last or as
 * soon as the last one fails, and returns the first response that has written
 * text. The others are cancelled. Null when none of them writes anything.
 */
export function firstToWrite(
  attempts: readonly (() => Promise<Response | null>)[],
  staggerMs: number,
  signal?: AbortSignal
): Promise<Response | null> {
  return new Promise((resolve) => {
    const running = new Set<Source>()
    const timers: ReturnType<typeof setTimeout>[] = []
    let next = 0
    let pending = 0
    let decided = false
    const finish = (response: Response | null, keep?: Source) => {
      if (decided) return
      decided = true
      timers.forEach(clearTimeout)
      for (const src of running) if (src !== keep) drop(src)
      resolve(response)
    }
    const launch = async (index: number) => {
      if (decided || index !== next || index >= attempts.length) return
      next++
      pending++
      timers.push(setTimeout(() => void launch(index + 1), staggerMs))
      try {
        const response = await attempts[index]()
        const src = response ? source(response) : null
        if (decided) return drop(src)
        if (response && src) {
          running.add(src)
          while (!src.done && !src.texted) await pull(src)
          if (src.texted) return finish(new Response(replay(src), { headers: response.headers }), src)
        }
      } catch {
        /* try the next one */
      }
      pending--
      void launch(index + 1)
      if (!pending && next >= attempts.length) finish(null)
    }
    signal?.addEventListener("abort", () => finish(null), { once: true })
    if (signal?.aborted || !attempts.length) return finish(null)
    void launch(0)
  })
}

/** What was already read from a source, followed by the rest of it. */
function replay(src: Source): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const flush = (controller: ReadableStreamDefaultController<Uint8Array>) => {
    if (src.held.length) controller.enqueue(encoder.encode(src.held.join("\n") + "\n"))
    src.held = []
  }
  return new ReadableStream<Uint8Array>({
    start(controller) {
      flush(controller)
      if (src.done) controller.close()
    },
    async pull(controller) {
      while (!src.done && !src.held.length) await pull(src)
      flush(controller)
      if (src.done) controller.close()
    },
    cancel: () => drop(src),
  })
}

const SLOW = Symbol("slow")

/**
 * The first stage of the hedge, for routes whose response only arrives with
 * the first token: if `primary` has not resolved after `afterMs`, start the
 * backup and take whichever resolves first with a usable result. When both
 * fail, the primary's result (its error) is returned so the caller can say
 * what went wrong. The loser is reported through `onLoser` to be cancelled.
 */
export async function firstResponding<T>({
  primary,
  startBackup,
  afterMs,
  usable,
  onLoser,
}: {
  primary: Promise<T>
  startBackup: () => Promise<T>
  afterMs: number
  usable: (result: T) => boolean
  onLoser?: (loser: "primary" | "backup", result: Promise<T>) => void
}): Promise<{ result: T; from: "primary" | "backup"; elapsedMs: number }> {
  const started = Date.now()
  let timer: ReturnType<typeof setTimeout> | undefined
  const early = await Promise.race([
    primary,
    new Promise<typeof SLOW>((resolve) => {
      timer = setTimeout(() => resolve(SLOW), afterMs)
    }),
  ])
  clearTimeout(timer)
  if (early !== SLOW) return { result: early, from: "primary", elapsedMs: Date.now() - started }

  const backup = startBackup()
  const tagged = [
    primary.then((result) => ({ result, from: "primary" as const })),
    backup.then((result) => ({ result, from: "backup" as const })),
  ]
  const winner = await new Promise<{ result: T; from: "primary" | "backup" } | null>((resolve) => {
    let pending = tagged.length
    for (const p of tagged) {
      p.then(
        (entry) => {
          if (usable(entry.result)) resolve(entry)
          else if (--pending === 0) resolve(null)
        },
        () => {
          if (--pending === 0) resolve(null)
        }
      )
    }
  })
  if (!winner) return { result: await primary, from: "primary", elapsedMs: Date.now() - started }
  onLoser?.(winner.from === "primary" ? "backup" : "primary", winner.from === "primary" ? backup : primary)
  return { ...winner, elapsedMs: Date.now() - started }
}
