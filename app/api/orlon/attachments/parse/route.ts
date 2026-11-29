import { webFetch } from "@/lib/orlon/legacy-web"
import { deviceId, SESSION_COOKIE, sessionToken } from "@/lib/orlon/session"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  let body: { name?: unknown; data?: unknown }
  try {
    body = (await request.json()) as { name?: unknown; data?: unknown }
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
      signal: request.signal,
    })

    const data = await upstream.json().catch(() => null)
    if (!upstream.ok) {
      const message =
        data && typeof data === "object" && typeof data.error === "string"
          ? data.error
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
