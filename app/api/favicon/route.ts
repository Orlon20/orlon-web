/**
 * One same-origin favicon endpoint. The browser never talks to a third-party
 * icon service directly, and a missing icon becomes a local letter tile
 * instead of a failed request in the console.
 *
 * The host is only used as a path segment for DuckDuckGo's icon service. The
 * app never fetches the site itself, so an arbitrary host cannot become an
 * internal request. Results are cached in memory and by the browser.
 */
const HOST =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
const BLOCKED =
  /(?:^|\.)(?:localhost|local|internal|home|lan|test|invalid|example)$/i
const MAX_BYTES = 256 * 1024
// Raster only. An SVG relayed from this origin would be a scriptable document.
const RASTER =
  /^image\/(?:png|x-icon|vnd\.microsoft\.icon|webp|jpeg|gif|avif|bmp)$/i
const TTL = 24 * 60 * 60 * 1000
const MAX_ENTRIES = 500

type Cached = { body: ArrayBuffer; type: string; at: number }
const cache = new Map<string, Cached>()

function hueOf(host: string) {
  let h = 0
  for (let i = 0; i < host.length; i++) h = (h * 31 + host.charCodeAt(i)) % 360
  return h
}

/** A small letter tile so every request succeeds, even when the site has no icon. */
function fallback(host: string) {
  const letter = (
    host.replace(/^(m|en|docs|blog|news)\./, "").match(/[a-z0-9]/i)?.[0] || "?"
  ).toUpperCase()
  const fill = `hsl(${hueOf(host)} 32% 44%)`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${fill}"/><text x="32" y="41" fill="#fff" font-family="system-ui,sans-serif" font-size="32" font-weight="600" text-anchor="middle">${letter}</text></svg>`
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      // The tile stands in for a missing icon, so it may be replaced once the
      // real one appears; don't hold it for a day like a real icon.
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  })
}

function validHost(raw: string) {
  const host = raw
    .trim()
    .toLowerCase()
    .replace(/^www\./, "")
  if (!host || !HOST.test(host) || BLOCKED.test(host)) return null
  return host
}

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("host") ?? ""
  const host = validHost(raw)
  if (!host) return fallback(raw.trim().toLowerCase())

  const now = Date.now()
  const hit = cache.get(host)
  if (hit && now - hit.at < TTL) {
    return new Response(hit.body, {
      headers: {
        "Content-Type": hit.type,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    })
  }

  try {
    const response = await fetch(
      `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`,
      {
        signal: AbortSignal.timeout(2500),
        headers: { "User-Agent": "Orlon icon proxy" },
      }
    )
    const type = response.headers.get("content-type") || "image/x-icon"
    const body = response.ok ? await response.arrayBuffer() : null
    // Raster only: an SVG served from this origin would be an XSS document.
    if (
      !body ||
      body.byteLength === 0 ||
      body.byteLength > MAX_BYTES ||
      !RASTER.test(type)
    ) {
      return fallback(host)
    }
    if (cache.size >= MAX_ENTRIES) {
      const oldest = cache.keys().next().value
      if (oldest) cache.delete(oldest)
    }
    cache.set(host, { body, type, at: now })
    return new Response(body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    })
  } catch {
    // Offline or the icon service timed out: the letter tile is still a
    // useful mark, and it keeps the page free of failed-resource errors.
    return fallback(host)
  }
}
