// Bookkeeping must not disappear when the answer ends.
//
// On Cloudflare Workers the invocation can be torn down the moment its
// response closes, so a `void promise` write for a usage counter or a saved
// message is simply dropped — and a client that navigates away mid-stream is
// the common case, not the edge one. `keepAlive` hands the work to
// `ctx.waitUntil`, which the runtime waits for. These tests pin both halves:
// the task is registered, and a failure never escapes to the caller.
import assert from "node:assert/strict"
import { test } from "node:test"

import { keepAlive } from "../lib/server/background.ts"

const CONTEXT = Symbol.for("__cloudflare-context__")

function withCloudflareContext(ctx, run) {
  const had = Object.getOwnPropertyDescriptor(globalThis, CONTEXT)
  Object.defineProperty(globalThis, CONTEXT, {
    value: { env: {}, ctx },
    configurable: true,
  })
  try {
    return run()
  } finally {
    if (had) Object.defineProperty(globalThis, CONTEXT, had)
    else delete globalThis[CONTEXT]
  }
}

test("work is registered with the worker so it survives the response", async () => {
  const registered = []
  let finished = false

  await withCloudflareContext(
    { waitUntil: (promise) => registered.push(promise) },
    async () => {
      const task = (async () => {
        await new Promise((resolve) => setTimeout(resolve, 5))
        finished = true
      })()
      const kept = keepAlive(task)
      assert.equal(registered.length, 1, "waitUntil was called exactly once")
      assert.equal(finished, false, "the work had not finished yet")
      await kept
      assert.equal(finished, true, "the registered promise settles")
    }
  )
})

test("without a worker context the work still runs to completion", async () => {
  const ran = []
  await keepAlive(
    (async () => {
      ran.push("done")
    })()
  )
  assert.deepEqual(ran, ["done"])
})

test("a failing background task is logged, never thrown at the answer", async () => {
  const errors = []
  const original = console.error
  console.error = (...args) => errors.push(args)
  try {
    await keepAlive(Promise.reject(new Error("database unavailable")))
  } finally {
    console.error = original
  }
  assert.equal(errors.length, 1)
  assert.match(String(errors[0][1]), /database unavailable/)
})

test("a context that refuses more work does not break the answer", async () => {
  await withCloudflareContext(
    {
      waitUntil: () => {
        throw new Error("request already finished")
      },
    },
    async () => {
      await keepAlive(Promise.resolve())
    }
  )
})
