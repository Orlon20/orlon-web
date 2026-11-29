import { webFetch } from "@/lib/orlon/legacy-web"
import { fail, json, readBoundedText } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceCookie,
  deviceId,
  SESSION_COOKIE,
  sessionToken,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

/**
 * Discover lives in Orlon's web worker (sources, index, ranking, eligibility,
 * plain-language search, saved items). This route only forwards a strict
 * allowlist of its endpoints, passing the same session and device cookies the
 * worker already uses, so its limits, caching and account checks still apply.
 */
const ID = /^[a-f0-9]{16}$/

type Rule = { methods: string[]; binary?: boolean; write?: boolean }

function ruleFor(parts: string[], method: string): Rule | null {
  const [head, id, extra] = parts
  if (extra !== undefined) return null
  if (parts.length === 0) return { methods: ["GET", "POST"] }
  if (parts.length === 1) {
    if (head === "understand") return { methods: ["POST"] }
    if (["home", "categories", "sources", "location"].includes(head))
      return { methods: ["GET"] }
    if (head === "saved")
      return { methods: ["GET", "POST"], write: method === "POST" }
    // The person's own Discover profile (interests, skills, goals...),
    // which personalises "For you". Reading needs an account too.
    if (head === "preferences")
      return { methods: ["GET", "PUT", "DELETE"], write: method !== "GET" }
    return null
  }
  if (!ID.test(id)) return null
  if (head === "item") return { methods: ["GET"] }
  if (head === "logo") return { methods: ["GET"], binary: true }
  if (head === "saved") return { methods: ["DELETE"], write: true }
  return null
}

async function forward(request: Request, parts: string[]) {
  const rule = ruleFor(parts, request.method)
  if (!rule || !rule.methods.includes(request.method))
    return fail(404, "Not found.")
  if (rule.write || request.method === "DELETE") {
    const origin = assertSameOrigin(request)
    if (origin) return fail(403, origin)
  }

  const token = sessionToken(request)
  if (
    (rule.write || parts[0] === "saved" || parts[0] === "preferences") &&
    !token
  ) {
    return fail(
      401,
      parts[0] === "preferences"
        ? "Sign in to personalise Discover."
        : "Sign in to save opportunities."
    )
  }

  const { device, fresh } = deviceId(request)
  const cookie = [
    `orlon_device=${device}`,
    token ? `${SESSION_COOKIE}=${token}` : "",
  ]
    .filter(Boolean)
    .join("; ")
  const search = new URL(request.url).search
  const target = `/api/discover${parts.length ? `/${parts.join("/")}` : ""}${search}`

  let body: string | undefined
  if (request.method === "POST" || request.method === "PUT") {
    const text = await readBoundedText(request, 8000)
    if (text === null) return fail(413, "That request is too large.")
    body = text
  }

  const init: RequestInit = {
    method: request.method,
    headers: {
      Accept: rule.binary ? "image/*" : "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      Cookie: cookie,
      "X-Orlon-Client": "web",
      "User-Agent": "Orlon-Web",
    },
    body,
    cache: "no-store",
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]),
  }

  let reply: Response
  try {
    reply = await webFetch(target, init)
    // `next dev` has no local orlon-web service. Read-only Discover requests
    // can use the deployed proxy so the feed still works while developing.
    if (
      process.env.NODE_ENV !== "production" &&
      request.method === "GET" &&
      reply.status === 503
    ) {
      const text = await reply
        .clone()
        .text()
        .catch(() => "")
      if (/worker .*not found|running locally/i.test(text)) {
        const origin = (
          process.env.ORLON_DISCOVER_ORIGIN || "https://orlon.org"
        ).replace(/\/$/, "")
        reply = await fetch(
          `${origin}/api/orlon${target.replace(/^\/api/, "")}`,
          init
        )
      }
    }
  } catch {
    return fail(503, "Discover can't be reached right now. Try again.")
  }

  const cookies = fresh ? [deviceCookie(device)] : []

  if (rule.binary) {
    if (!reply.ok) return new Response(null, { status: 404 })
    const type = reply.headers.get("content-type") || ""
    if (!type.startsWith("image/")) return new Response(null, { status: 404 })
    return new Response(reply.body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=604800",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    })
  }

  // Discover isn't deployed on the configured origin: say so, never fake it.
  if (reply.status === 404 && parts[0] !== "item") {
    return json(
      { error: "Discover isn't available yet.", code: "discover_unavailable" },
      503,
      cookies
    )
  }

  const text = await reply.text()
  return new Response(text, {
    status: reply.status,
    headers: [
      ["Content-Type", "application/json"],
      ["Cache-Control", "no-store"],
      ...cookies.map((c) => ["Set-Cookie", c] as [string, string]),
    ],
  })
}

type Ctx = { params: Promise<{ path?: string[] }> }
const handle = async (request: Request, { params }: Ctx) =>
  forward(request, (await params).path ?? [])

export { handle as GET, handle as POST, handle as PUT, handle as DELETE }
