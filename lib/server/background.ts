/**
 * Work that must finish after the answer has been sent.
 *
 * On Cloudflare Workers the runtime is free to stop the invocation the moment
 * its response ends, so a write started with `void promise` can be dropped:
 * the usage counter, the person's message, and the saved reply all disappear
 * when someone navigates away mid-stream. `ctx.waitUntil` keeps the invocation
 * alive until the promise settles.
 *
 * Off Workers (tests, `next dev`, `next start`) there is no such context, so
 * the promise simply runs to completion.
 */
type WaitUntil = (task: Promise<unknown>) => void

/**
 * The Cloudflare request context OpenNext stores on a global symbol, read the
 * same way `getCloudflareContext()` reads it, but synchronously so it can be
 * used from a callback that is not `async`.
 */
function cloudflareWaitUntil(): WaitUntil | null {
  try {
    const store = (globalThis as unknown as Record<symbol, unknown>)[
      Symbol.for("__cloudflare-context__")
    ] as { ctx?: { waitUntil?: unknown } } | undefined
    const waitUntil = store?.ctx?.waitUntil
    return typeof waitUntil === "function"
      ? (waitUntil.bind(store?.ctx) as WaitUntil)
      : null
  } catch {
    return null
  }
}

/**
 * Keep a promise alive past the end of the response.
 *
 * Returns the same work as a promise that never rejects, so a caller may await
 * it when the result is needed for a test, and ignore it otherwise. A failure
 * is logged rather than thrown: bookkeeping must never break an answer.
 */
export function keepAlive(task: Promise<unknown>): Promise<void> {
  const settled = task.then(
    () => undefined,
    (error) => {
      console.error("Background task failed:", error)
    }
  )
  const waitUntil = cloudflareWaitUntil()
  if (waitUntil) {
    try {
      waitUntil(settled)
      return settled
    } catch {
      // A context that cannot take more work is no worse than no context.
    }
  }
  return settled
}
