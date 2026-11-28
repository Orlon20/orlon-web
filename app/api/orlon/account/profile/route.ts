import {
  errorText,
  fail,
  json,
  orlonFetch,
  readBody,
} from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

const IMAGE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/

/** The signed-in person's display name, colour and photo. */
export async function GET(request: Request) {
  const session = await getSession(request)
  if (session.state !== "signedIn") return fail(401, "Sign in first.")
  const { reply, data } = await orlonFetch(request, "/v1/auth/profile", {
    method: "POST",
    token: session.token,
    body: { get: true },
  })
  if (!reply?.ok) return json({ available: false })

  const image =
    typeof data.image === "string" && IMAGE.test(data.image) ? data.image : null
  const googleImage =
    typeof data.googleImage === "string" &&
    data.googleImage.startsWith("https://")
      ? data.googleImage
      : null
  return json({
    available: true,
    name: typeof data.name === "string" ? data.name.slice(0, 24) : null,
    color:
      typeof data.color === "string" && /^#[0-9a-fA-F]{6}$/.test(data.color)
        ? data.color
        : null,
    image: image || googleImage,
  })
}

const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/

/** Update the display name or profile photo (same limits as orlon.org). */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  const session = await getSession(request)
  if (session.state !== "signedIn") return fail(401, "Sign in first.")

  const body = await readBody(request, 600_000)
  const update: Record<string, string> = {}
  if (typeof body?.name === "string") {
    const name = body.name.trim()
    if (!name || name.length > 24)
      return fail(400, "Use a name of 1 to 24 characters.")
    update.name = name
  }
  if (typeof body?.image === "string") {
    if (body.image.length > 500_000 || !JPEG.test(body.image)) {
      return fail(400, "Choose a JPEG photo under 500 KB.")
    }
    update.image = body.image
  }
  if (Object.keys(update).length === 0) return fail(400, "Nothing to update.")

  const { reply, data } = await orlonFetch(request, "/v1/auth/profile", {
    method: "POST",
    token: session.token,
    body: update,
  })
  if (!reply) return fail(503, "Orlon can't connect right now. Try again.")
  if (!reply.ok)
    return fail(
      reply.status === 401 ? 401 : 400,
      errorText(data, "Couldn't save your profile.")
    )
  return json({ ok: true })
}
