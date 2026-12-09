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

type Source = {
  reader: ReadableStreamDefaultReader<Uint8Array>
  held: string[]
  partial: string
  done: boolean
  texted: boolean
}

const TEXT_PART = /^0:/

function source(response: Response): Source | null {
  if (!response.ok || !response.body) return null
  return { reader: response.body.getReader(), held: [], partial: "", done: false, texted: false }
}

/** Reads one chunk into complete lines; true once a text line was seen. */
async function pull(src: Source, decoder: TextDecoder): Promise<boolean> {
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
  src.partial += decoder.decode(value, { stream: true })
  let nl: number
  while ((nl = src.partial.indexOf("\n")) >= 0) {
    const line = src.partial.slice(0, nl)
    src.partial = src.partial.slice(nl + 1)
    src.held.push(line)
    if (TEXT_PART.test(line)) src.texted = true
  }
  return src.texted
}

/**
 * Returns the reply the person should see. `primary` is the response that
 * already arrived; `startBackup` is called at most once, only if the primary
 * is still silent after `afterMs`. `onOutcome` reports which one won, so the
 * caller can clean up after the loser (for example, trim its saved turn).
 */
export function hedgeFirstText({
  primary,
  startBackup,
  afterMs,
  signal,
  onOutcome,
  headers,
}: {
  primary: Response
  startBackup: () => Promise<Response | null>
  afterMs: number
  signal?: AbortSignal
  onOutcome?: (outcome: HedgeOutcome, primaryHeld: readonly string[]) => void
  headers?: HeadersInit
}): Response {
  const main = source(primary)
  if (!main) return primary
  const encoder = new TextEncoder()

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const decoder = new TextDecoder()
      const backupDecoder = new TextDecoder()
      let backup: Source | null = null
      let backupFailed = false
      let winner: Source | null = null
      let timer: ReturnType<typeof setTimeout> | undefined
      const emit = (lines: string[]) => {
        if (lines.length) controller.enqueue(encoder.encode(lines.join("\n") + "\n"))
      }

      try {
        // Race the main reply's first text against the deadline, then against
        // the backup's first text.
        let mainRead: Promise<boolean> | null = null
        let backupRead: Promise<boolean> | null = null
        const deadline = new Promise<"deadline">((resolve) => {
          timer = setTimeout(() => resolve("deadline"), afterMs)
        })
        let deadlinePassed = false

        while (!winner) {
          if (signal?.aborted) throw new Error("aborted")
          if (main.done && !main.texted) {
            // The main reply ended without text: let the backup answer if it
            // can, otherwise pass the main reply's ending (its error) through.
            if (backup && !backupFailed && !backup.done) {
              winner = (await waitForText(backup, backupDecoder)) ? backup : main
            } else winner = main
            break
          }
          mainRead ??= pull(main, decoder).then((t) => {
            mainRead = null
            return t
          })
          const racers: Promise<unknown>[] = [mainRead.then((t) => ({ who: "main" as const, t }))]
          if (!deadlinePassed) racers.push(deadline)
          if (backup && !backupFailed && !backup.done) {
            backupRead ??= pull(backup, backupDecoder).then((t) => {
              backupRead = null
              return t
            })
            racers.push(backupRead.then((t) => ({ who: "backup" as const, t })))
          }
          const first = (await Promise.race(racers)) as
            | "deadline"
            | { who: "main" | "backup"; t: boolean }
          if (first === "deadline") {
            deadlinePassed = true
            if (main.texted) continue
            const started = await startBackup().catch(() => null)
            backup = started ? source(started) : null
            if (!backup) backupFailed = true
            continue
          }
          if (first.who === "main" && first.t) winner = main
          else if (first.who === "backup") {
            if (first.t) winner = backup
            else if (backup?.done) backupFailed = true
          }
        }
        clearTimeout(timer)

        const loser = winner === main ? backup : main
        if (loser) void loser.reader.cancel().catch(() => {})
        onOutcome?.(winner === main ? "primary" : "backup", main.held)

        // Release the winner's held lines, then stream the rest through.
        const out = winner as Source
        const winnerDecoder = out === main ? decoder : backupDecoder
        emit(out.held)
        out.held = []
        while (!out.done) {
          if (signal?.aborted) throw new Error("aborted")
          await pull(out, winnerDecoder)
          emit(out.held)
          out.held = []
        }
        controller.close()
      } catch (error) {
        clearTimeout(timer)
        void main.reader.cancel().catch(() => {})
        void backup?.reader.cancel().catch(() => {})
        controller.error(error)
      }
    },
    cancel() {
      void main.reader.cancel().catch(() => {})
    },
  })

  return new Response(body, {
    status: primary.status,
    headers: headers ?? primary.headers,
  })
}

async function waitForText(src: Source, decoder: TextDecoder) {
  while (!src.done && !src.texted) await pull(src, decoder)
  return src.texted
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
