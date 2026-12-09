// First-words hedge: the reply that writes text first is the one shown.
import assert from "node:assert/strict"
import { test } from "node:test"

const { hedgeFirstText } = await import("../lib/orlon/hedge.ts")

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** A data-stream Response that writes `steps` as [delayMs, line] pairs. */
function stream(steps) {
  let cancelled = false
  const body = new ReadableStream({
    async start(controller) {
      for (const [delay, line] of steps) {
        await sleep(delay)
        if (cancelled) return
        controller.enqueue(new TextEncoder().encode(line + "\n"))
      }
      if (!cancelled) controller.close()
    },
    cancel() {
      cancelled = true
    },
  })
  const response = new Response(body, { headers: { "x-source": "test" } })
  response.wasCancelled = () => cancelled
  return response
}

const read = async (response) => (await response.text()).trim().split("\n")

test("a quick main reply wins and the backup is never started", async () => {
  let started = false
  const out = hedgeFirstText({
    primary: stream([[5, '8:[{"type":"turn"}]'], [10, '0:"Hello"'], [5, '0:" there"'], [1, 'd:{}']]),
    startBackup: async () => {
      started = true
      return stream([[1, '0:"backup"']])
    },
    afterMs: 200,
  })
  assert.deepEqual(await read(out), ['8:[{"type":"turn"}]', '0:"Hello"', '0:" there"', "d:{}"])
  assert.equal(started, false)
})

test("a silent main reply loses to a backup that answers first", async () => {
  const primary = stream([[5, '8:[{"type":"turn","conversationId":"c1"}]'], [600, '0:"late"']])
  let outcome = null
  let held = null
  const out = hedgeFirstText({
    primary,
    startBackup: async () => stream([[20, '8:[{"type":"backup"}]'], [20, '0:"Fast"'], [5, '0:" answer"']]),
    afterMs: 50,
    onOutcome: (o, h) => {
      outcome = o
      held = h
    },
  })
  const lines = await read(out)
  assert.deepEqual(lines, ['8:[{"type":"backup"}]', '0:"Fast"', '0:" answer"'])
  assert.equal(outcome, "backup")
  assert.ok(held.some((l) => l.includes("c1")), "the main reply's turn is reported for cleanup")
  assert.ok(!lines.some((l) => l.includes("late")), "nothing from the loser is shown")
  assert.equal(primary.wasCancelled(), true)
})

test("when the backup fails, the slow main reply still finishes", async () => {
  const out = hedgeFirstText({
    primary: stream([[5, '8:[{"type":"turn"}]'], [120, '0:"Slow but fine"']]),
    startBackup: async () => new Response("nope", { status: 503 }),
    afterMs: 30,
  })
  assert.deepEqual(await read(out), ['8:[{"type":"turn"}]', '0:"Slow but fine"'])
})

test("a backup that ends without text never wins", async () => {
  const out = hedgeFirstText({
    primary: stream([[150, '0:"Main"']]),
    startBackup: async () => stream([[10, '3:"error"']]),
    afterMs: 20,
  })
  assert.deepEqual(await read(out), ['0:"Main"'])
})

test("the abandoned turn's ids are found for cleanup", async () => {
  const { abandonedTurnOf, FIRST_WORDS_HEDGE_MS } = await import("../lib/orlon/hedge.ts")
  assert.deepEqual(
    abandonedTurnOf([
      '8:[{"type":"orlon-activity","step":{"id":"g"}}]',
      '8:[{"type":"orlon-turn","conversationId":"c-123456789","userMessageId":"m-987654321"}]',
    ]),
    { conversationId: "c-123456789", userMessageId: "m-987654321" }
  )
  assert.equal(abandonedTurnOf(['0:"text"', "not json"]), null)
  // The hedge must leave room for the backup inside five seconds.
  assert.ok(FIRST_WORDS_HEDGE_MS <= 3000)
})

test("a response that is slow to arrive at all is raced against the backup", async () => {
  const { firstResponding } = await import("../lib/orlon/hedge.ts")
  const later = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms))
  let loser = null
  const slow = await firstResponding({
    primary: later(300, { ok: true, id: "primary" }),
    startBackup: () => later(20, { ok: true, id: "backup" }),
    afterMs: 30,
    usable: (r) => r.ok,
    onLoser: (who) => (loser = who),
  })
  assert.equal(slow.result.id, "backup")
  assert.equal(loser, "primary")
  assert.ok(slow.elapsedMs < 200)

  let started = false
  const quick = await firstResponding({
    primary: later(5, { ok: true, id: "primary" }),
    startBackup: () => ((started = true), later(1, { ok: true, id: "backup" })),
    afterMs: 50,
    usable: (r) => r.ok,
  })
  assert.equal(quick.result.id, "primary")
  assert.equal(started, false)

  const bothFail = await firstResponding({
    primary: later(60, { ok: false, id: "primary-error" }),
    startBackup: () => later(5, { ok: false, id: "backup-error" }),
    afterMs: 10,
    usable: (r) => r.ok,
  })
  assert.equal(bothFail.result.id, "primary-error")
})
