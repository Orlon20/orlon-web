"use client"

/**
 * How Smart UI talks to the chat. Components never call the chat directly:
 * they ask, and the open conversation (chat.tsx) answers. Only plain text
 * crosses this boundary, capped in length; the chat sends it through the
 * normal pipeline, so account checks, limits and the model choice all apply.
 */

const MAX = 2000

type SubmitDetail = { text: string; resolve: (sent: boolean) => void }

// One submission at a time, decided synchronously, so rapid clicks (or two
// pieces clicked together) can never send twice.
let inFlight = false

/** Sends text as the person's next message. Resolves false if not sent. */
export function submitToChat(text: string): Promise<boolean> {
  const clean = text.trim().slice(0, MAX)
  if (!clean || typeof window === "undefined" || inFlight)
    return Promise.resolve(false)
  inFlight = true
  return new Promise<boolean>((resolve) => {
    let handled = false
    const detail: SubmitDetail = {
      text: clean,
      resolve: (sent) => {
        handled = true
        resolve(sent)
      },
    }
    window.dispatchEvent(new CustomEvent("orlon:submit", { detail }))
    // No conversation listening (for example a shared, read-only view).
    queueMicrotask(() => {
      if (!handled && !listening) resolve(false)
    })
  }).finally(() => {
    inFlight = false
  })
}

/** True while a submission is on its way (for components' own guards). */
export const isSubmitting = () => inFlight

let listening = 0

/** Lets the open conversation receive submissions. Returns a cleanup. */
export function listenForSubmissions(send: (text: string) => Promise<boolean>) {
  const onSubmit = (event: Event) => {
    const detail = (event as CustomEvent<SubmitDetail>).detail
    if (!detail || typeof detail.text !== "string") return
    send(detail.text.slice(0, MAX))
      .then((sent) => detail.resolve(sent))
      .catch(() => detail.resolve(false))
  }
  listening++
  window.addEventListener("orlon:submit", onSubmit)
  return () => {
    listening--
    window.removeEventListener("orlon:submit", onSubmit)
  }
}

/** Prefills the composer draft with text (e.g. a selected quote) and focuses it. */
export function quoteToComposer(text: string) {
  if (!text.trim() || typeof window === "undefined") return
  window.dispatchEvent(
    new CustomEvent("orlon:draft", { detail: { text: text.slice(0, MAX) } })
  )
}

export function listenForComposerDraft(apply: (text: string) => void) {
  const onDraft = (event: Event) => {
    const text = (event as CustomEvent<{ text?: string }>).detail?.text
    if (typeof text === "string" && text.trim()) apply(text)
  }
  window.addEventListener("orlon:draft", onDraft)
  return () => window.removeEventListener("orlon:draft", onDraft)
}

/** Puts text in the composer for the person to finish (never sends). */
export function composeInChat(text: string) {
  window.dispatchEvent(
    new CustomEvent("orlon:compose", { detail: text.slice(0, MAX) })
  )
}
