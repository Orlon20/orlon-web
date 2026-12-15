import { safeUpstreamMessage } from "@/lib/orlon/error-text"
import { webFetch } from "@/lib/orlon/legacy-web"
import { readBoundedText } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceId,
  SESSION_COOKIE,
  sessionToken,
} from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { NextResponse } from "next/server"

// Documents are capped at 9.5 MB on the client; base64 adds about a third.
const MAX_BODY_CHARS = 13_000_000

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request)
  if (blocked) {
    return NextResponse.json({ error: blocked }, { status: 403 })
  }
  const rl = await checkRateLimit(
    "RATE_API",
    `attachments:${clientNetworkKey(request)}`
  )
  if (!rl.success) {
    return NextResponse.json(
      { error: "Too many documents. Try again shortly." },
      { status: 429 }
    )
  }

  const raw = await readBoundedText(request, MAX_BODY_CHARS)
  if (raw === null) {
    return NextResponse.json(
      { error: "That document is too large." },
      { status: 413 }
    )
  }
  let body: { name?: unknown; data?: unknown }
  try {
    body = JSON.parse(raw) as { name?: unknown; data?: unknown }
  } catch {
    return NextResponse.json(
      { error: "Invalid attachment payload." },
      { status: 400 }
    )
  }

  if (
    typeof body.name !== "string" ||
    !body.name.trim() ||
    typeof body.data !== "string" ||
    !body.data
  ) {
    return NextResponse.json(
      { error: "Attachment name and data are required." },
      { status: 422 }
    )
  }
  if (body.name.length > 255 || body.data.length > MAX_BODY_CHARS) {
    return NextResponse.json(
      { error: "That document is too large." },
      { status: 413 }
    )
  }

  const token = sessionToken(request)
  const { device } = deviceId(request)
  const cookie = [
    `orlon_device=${device}`,
    token ? `${SESSION_COOKIE}=${token}` : "",
  ]
    .filter(Boolean)
    .join("; ")

  try {
    const upstream = await webFetch("/api/attachments/parse", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Cookie: cookie,
        "X-Orlon-Client": "web",
        "User-Agent": "Orlon-Web",
      },
      body: JSON.stringify({
        name: body.name,
        data: body.data,
      }),
      signal: AbortSignal.any([
        request.signal,
        AbortSignal.timeout(60_000),
      ]),
    })

    const data = await upstream.json().catch(() => null)
    if (!upstream.ok) {
      const rawError =
        data && typeof data === "object"
          ? (data as { error?: unknown; message?: unknown }).error ??
            (data as { message?: unknown }).message
          : ""
      const code =
        data && typeof data === "object" && typeof (data as { code?: unknown }).code === "string"
          ? (data as { code: string }).code
          : undefined
      const message = rawError
        ? safeUpstreamMessage(rawError, { status: upstream.status, code })
        : "That document couldn't be read."
      return NextResponse.json({ error: message }, { status: upstream.status })
    }
    return NextResponse.json(data)
  } catch {
    return NextResponse.json(
      { error: "Could not reach the document parser." },
      { status: 502 }
    )
  }
}
