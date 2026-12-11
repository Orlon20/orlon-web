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

test("a main reply that starts writing while the backup connects is shown", async () => {
  const began = Date.now()
  const out = hedgeFirstText({
    primary: stream([[60, '0:"Main"'], [1, "d:{}"]]),
    // A backup stuck connecting used to block the main reply entirely.
    startBackup: () => sleep(1500).then(() => stream([[1, '0:"backup"']])),
    afterMs: 20,
  })
  assert.deepEqual(await read(out), ['0:"Main"', "d:{}"])
  assert.ok(Date.now() - began < 800)
})

test("a searched turn's clock starts when it begins writing, and the backup sees what was found", async () => {
  const { startsWriting } = await import("../lib/orlon/hedge.ts")
  const searching = '8:[{"type":"orlon-activity","step":{"id":"1","phase":"search","state":"active"}}]'
  const sources = '8:[{"type":"orlon-sources","sources":[{"url":"https://a.test","title":"A"}]}]'
  const writing = '8:[{"type":"orlon-activity","step":{"id":"2","phase":"generation","state":"active"}}]'
  assert.equal(startsWriting(searching), false)
  assert.equal(startsWriting(writing), true)
  let seen = null
  const began = Date.now()
  const out = hedgeFirstText({
    primary: stream([[1, searching], [120, sources], [1, writing], [3000, '0:"late"']]),
    startBackup: async (held) => {
      seen = { held, at: Date.now() - began }
      return stream([[1, '0:"From the sources"']])
    },
    afterMs: 2500,
    writing: { seen: startsWriting, afterMs: 40 },
  })
  assert.deepEqual(await read(out), ['0:"From the sources"'])
  assert.ok(seen.at >= 150 && seen.at < 1000, `started at ${seen.at}`)
  assert.ok(seen.held.includes(sources))
})

test("a main reply that breaks before any text leaves the backup to answer", async () => {
  const broken = new Response(new ReadableStream({
    async start(controller) {
      await sleep(60)
      controller.error(new Error("dropped"))
    },
  }))
  const out = hedgeFirstText({
    primary: broken,
    startBackup: async () => stream([[80, '0:"Rescued"']]),
    afterMs: 20,
  })
  assert.deepEqual(await read(out), ['0:"Rescued"'])
})

test("the second backup joins when the first is silent or fails", async () => {
  const { firstToWrite } = await import("../lib/orlon/hedge.ts")
  const silent = stream([[2000, '0:"one"']])
  const slow = await firstToWrite([async () => silent, async () => stream([[5, "8:[]"], [5, '0:"two"'], [5, "d:{}"]])], 30)
  assert.deepEqual(await read(slow), ["8:[]", '0:"two"', "d:{}"])
  assert.equal(silent.wasCancelled(), true)

  const began = Date.now()
  const failed = await firstToWrite([async () => null, async () => stream([[5, '0:"two"']])], 5000)
  assert.deepEqual(await read(failed), ['0:"two"'])
  assert.ok(Date.now() - began < 1000, "a failure doesn't wait out the stagger")

  let used = false
  const quick = await firstToWrite([async () => stream([[5, '0:"one"']]), async () => ((used = true), null)], 200)
  assert.deepEqual(await read(quick), ['0:"one"'])
  assert.equal(used, false)
  assert.equal(await firstToWrite([async () => null, async () => null], 10), null)
})

const step = (id, phase, state) => `8:${JSON.stringify([{ type: "orlon-activity", step: { id, phase, state } }])}`

test("lookup progress is shown while it happens, and only once", async () => {
  const { closeLookups, isLookupProgress } = await import("../lib/orlon/hedge.ts")
  const turn = '8:[{"type":"orlon-turn","conversationId":"c","userMessageId":"u"}]'
  const out = hedgeFirstText({
    primary: stream([[1, turn], [5, step("1", "search", "active")], [250, step("1", "search", "completed")], [5, step("2", "generation", "active")], [20, '0:"Answer"']]),
    startBackup: async () => null,
    afterMs: 2000,
    progress: { show: isLookupProgress, close: (shown) => closeLookups(shown, true) },
  })
  const began = Date.now()
  const reader = out.body.getReader()
  const first = new TextDecoder().decode((await reader.read()).value)
  assert.ok(Date.now() - began < 150, "it doesn't wait for the answer")
  assert.equal(first.trim(), step("1", "search", "active"))
  let rest = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    rest += new TextDecoder().decode(value)
  }
  assert.deepEqual(rest.trim().split("\n"), [step("1", "search", "completed"), turn, step("2", "generation", "active"), '0:"Answer"'])
})

test("a backup that takes over closes the lookup it interrupted", async () => {
  const { closeLookups, isLookupProgress } = await import("../lib/orlon/hedge.ts")
  for (const [found, state] of [[true, "completed"], [false, "cancelled"]]) {
    const out = hedgeFirstText({
      primary: stream([[1, step("1", "search", "active")], [3000, '0:"late"']]),
      startBackup: async () => stream([[1, '0:"From the backup"']]),
      afterMs: 60,
      progress: { show: isLookupProgress, close: (shown) => closeLookups(shown, found) },
    })
    assert.deepEqual(await read(out), [step("1", "search", "active"), step("1", "search", state), '0:"From the backup"'])
  }
})

test("only plain lookup lines count as progress", async () => {
  const { isLookupProgress } = await import("../lib/orlon/hedge.ts")
  assert.equal(isLookupProgress(step("1", "generation", "active")), false)
  assert.equal(isLookupProgress('8:[{"type":"orlon-turn"},{"type":"orlon-activity","step":{"id":"1","phase":"search","state":"active"}}]'), false)
  assert.equal(isLookupProgress('0:"text"'), false)
  assert.equal(isLookupProgress("8:broken"), false)
})
