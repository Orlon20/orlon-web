import { json, orlonFetch, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, sessionToken, throttled } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

/**
 * A thumb on one answer.
 *
 * The rating is forwarded to Orlon's API, which counts it per model and per
 * task type. Nothing about the conversation is sent: only which model answered,
 * up or down, and the kind of question it was. That is enough to see which
 * models people trust and where they struggle, without reading anyone's chats.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return json({ error: origin }, 403)
  if (throttled(request, "feedback")) return json({ error: "Too many ratings." }, 429)

  const body = await readBody(request, 1000)
  const rating = body?.rating === "up" ? "up" : body?.rating === "down" ? "down" : null
  const model = typeof body?.model === "string" ? body.model.trim() : ""
  if (!rating || !model || model.length > 140) {
    return json({ error: "Rate an answer up or down." }, 400)
  }

  // The kind of question, from the fixed set the API counts.
  const TASKS = ["general", "coding", "reasoning", "writing", "vision"]
  const task =
    typeof body?.task === "string" && TASKS.includes(body.task)
      ? body.task
      : undefined

  const { reply, cookies } = await orlonFetch(request, "/v1/feedback", {
    method: "POST",
    token: sessionToken(request),
    body: { rating, model, ...(task ? { task } : {}) },
  })

  // A rating is a courtesy: a failed one must never surface as an error in the
  // conversation. The button simply does not stick.
  return json({ ok: Boolean(reply?.ok) }, 200, cookies)
}
