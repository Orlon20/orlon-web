import { worker } from "@/lib/orlon/image-service"
import { cappedBody, fail } from "@/lib/orlon/route-utils"

export const dynamic = "force-dynamic"

// Local, private and link-local hosts are never a public picture. This is a
// second line of defence on top of the web worker's own check: it also covers
// a misconfigured or regressed binding, and stops the route being used as an
// internal network probe. A hostname that resolves to a private address (DNS
// rebinding, nip.io) can only be stopped by the worker's own resolution
// check; this filter is honest about being textual.
function ipv4Private(host: string): boolean {
  return (
    /^127\./.test(host) ||
    /^0\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    // Carrier-grade NAT.
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
  )
}

function isPrivateHost(hostname: string): boolean {
  // A fully-qualified name keeps its trailing dot ("localhost."), and IPv6
  // literals arrive bracketed; normalize both before matching.
  const host = hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "")
  if (!host) return true
  if (host === "localhost" || host.endsWith(".localhost")) return true
  if (host === "metadata" || host === "metadata.google.internal") return true
  if (host.endsWith(".internal") || host.endsWith(".local")) return true
  if (host.includes(":")) {
    if (host === "::" || host === "::1") return true
    // Unique-local and link-local IPv6.
    if (/^(fc|fd)/.test(host)) return true
    if (/^fe[89ab]/.test(host)) return true
    // IPv4-mapped IPv6 hides an IPv4 address in the last 32 bits:
    // ::ffff:127.0.0.1, or its normalized hex form ::ffff:7f00:1.
    const mapped = /(?:^|:)((?:\d{1,3}\.){3}\d{1,3})$/.exec(host)
    if (mapped) return ipv4Private(mapped[1])
    const hex = /::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host)
    if (hex) {
      const high = parseInt(hex[1], 16)
      const low = parseInt(hex[2], 16)
      return ipv4Private(
        `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`
      )
    }
    return false
  }
  return ipv4Private(host)
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024

/**
 * A picture from the web, relayed through Orlon so the page only ever loads
 * images from its own origin. Orlon's web worker fetches it and refuses
 * anything that is not a public https image; this route only checks the
 * address is https and passes image responses through.
 */
export async function GET(request: Request) {
  const u = new URL(request.url).searchParams.get("u") ?? ""
  let target: URL
  try {
    target = new URL(u)
  } catch {
    return fail(422, "That isn't a picture address.")
  }
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    isPrivateHost(target.hostname) ||
    u.length > 2000
  )
    return fail(422, "That isn't a picture address.")

  const reply = await worker(
    request,
    `/api/web-image?u=${encodeURIComponent(target.href)}`,
    { accept: "image/*" }
  ).catch(() => null)
  const type = reply?.headers.get("Content-Type") ?? ""
  if (!reply?.ok || !reply.body || !/^image\//.test(type))
    return fail(502, "That picture isn't available.")
  if (reply.url) {
    try {
      const final = new URL(reply.url)
      if (final.protocol !== "https:" || isPrivateHost(final.hostname))
        return fail(502, "That picture isn't available.")
    } catch {
      return fail(502, "That picture isn't available.")
    }
  }
  const length = Number(reply.headers.get("Content-Length"))
  if (Number.isFinite(length) && length > MAX_IMAGE_BYTES)
    return fail(413, "That picture is too large.")
  return new Response(cappedBody(reply.body, MAX_IMAGE_BYTES), {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  })
}
