import { updateSession } from "@/utils/supabase/middleware"
import { NextRequest, NextResponse } from "next/server"
import { validateCsrfToken } from "./lib/csrf"

const ADMIN_HOSTNAME = "admin.orlon.org"

/** Reading pages that use the public shell and are safe to cache. */
const PUBLIC_CONTENT = new Set(["/terms", "/privacy"])

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/**
 * Cross-site request forgery guard for API writes.
 *
 * Browsers always attach `Origin` (and modern ones `Sec-Fetch-Site`) to
 * cross-origin and same-origin POST/PUT/DELETE fetches, so rejecting any
 * write whose origin is not this site blocks forged requests while leaving
 * the AI SDK's streaming fetch untouched (it is a normal same-origin POST).
 * Requests with neither header come from non-browser clients, which cannot
 * carry a victim's cookies, so they are not a CSRF vector.
 */
function isCrossSiteWrite(request: NextRequest): boolean {
  if (SAFE_METHODS.has(request.method)) return false

  const site = request.headers.get("sec-fetch-site")
  if (site && site !== "same-origin" && site !== "none") return true

  const origin = request.headers.get("origin")
  if (!origin) return false
  if (origin === "null") return true

  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host")
  try {
    return new URL(origin).host !== host
  } catch {
    return true
  }
}

/** Headers every response gets, including /api (cheap, never breaks JSON). */
const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(self), microphone=(self), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
}

function withSecurityHeaders(
  response: NextResponse,
  secure: boolean,
  noindex = false
) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(name, value)
  }
  if (noindex) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow")
  }
  if (secure) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    )
  }
  return response
}

function isStagingHost(request: NextRequest): boolean {
  return getHostname(request) === "staging.orlon.org"
}

/** Routes that must never appear in a search or AI index. */
function privateForRobots(pathname: string): boolean {
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/c/") ||
    pathname.startsWith("/p/") ||
    pathname === "/saved" ||
    pathname.startsWith("/saved/") ||
    pathname === "/projects" ||
    pathname.startsWith("/projects/") ||
    pathname === "/auth" ||
    pathname.startsWith("/auth/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/create" ||
    pathname.startsWith("/create/") ||
    pathname === "/share" ||
    pathname.startsWith("/share/") ||
    pathname === "/chat" ||
    pathname === "/discover" ||
    pathname.startsWith("/discover/")
  )
}

/** The deployment's Supabase origin, or "" when it is unset or malformed. */
function supabaseOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!raw) return ""
  try {
    return new URL(raw).origin
  } catch {
    return ""
  }
}

/**
 * Content-Security-Policy for pages.
 *
 * `unsafe-inline` is required by Next's inline bootstrap scripts; `unsafe-eval`
 * is only needed by the dev overlay, so production runs without it. `base-uri`
 * and `object-src` are locked down because plugins are not used, and
 * `frame-ancestors`/`form-action` stop the page being framed or silently
 * posting elsewhere.
 */
function contentSecurityPolicy(isDev: boolean): string {
  const supabase = supabaseOrigin()
  const script = isDev
    ? "'self' 'unsafe-inline' 'unsafe-eval' https://cdnjs.cloudflare.com https://assets.onedollarstats.com https://static.cloudflareinsights.com https://challenges.cloudflare.com"
    : "'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://analytics.umami.is https://vercel.live https://assets.onedollarstats.com https://static.cloudflareinsights.com https://challenges.cloudflare.com"
  const connect = isDev
    ? `'self' wss: https://api.openai.com https://api.mistral.ai https://api.supabase.com ${supabase} https://api.github.com https://collector.onedollarstats.com https://cloudflareinsights.com https://challenges.cloudflare.com`
    : `'self' wss: https://api.openai.com https://api.mistral.ai https://api.supabase.com ${supabase} https://api-gateway.umami.dev https://api.github.com https://collector.onedollarstats.com https://cloudflareinsights.com https://challenges.cloudflare.com`
  return [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    // Read-aloud plays a same-origin WAV from a short-lived blob URL.
    "media-src 'self' blob:",
    "img-src 'self' data: https: blob:",
    `connect-src ${connect}`,
    "frame-src 'self' https://vercel.live https://challenges.cloudflare.com",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ")
}

function getHostname(request: NextRequest): string {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host") || ""
  return host.split(":")[0].toLowerCase()
}

function isAdminHost(request: NextRequest): boolean {
  const hostname = getHostname(request)
  return hostname === ADMIN_HOSTNAME || hostname === "admin.localhost"
}

function stagingBasicAuth(request: NextRequest) {
  const expectedPair = process.env.ORLON_STAGING_BASIC_AUTH?.trim()
  if (!expectedPair) return null
  let expected = ""
  try {
    expected = `Basic ${btoa(expectedPair)}`
  } catch {
    return null
  }
  if (request.headers.get("authorization") === expected) return null
  return new NextResponse("Orlon staging requires authorization.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Orlon staging", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  })
}

/**
 * A staging deployment may look at real account data, but it must not edit
 * live chats, preferences, subscriptions or Discover saves. Sign-in and MFA
 * cookies are the only writes allowed; read-only search and the import pull
 * are explicitly safe.
 */
const READ_ONLY_WRITE =
  /^\/api\/(?:orlon\/account\/(?:login|logout|mfa(?:\/.*)?|google)|orlon\/legacy-chats|orlon\/discover(?:\/understand)?|create-chat|create-guest)$/

function readOnlyBlock(request: NextRequest, pathname: string) {
  if (process.env.ORLON_READ_ONLY !== "1") return null
  if (SAFE_METHODS.has(request.method)) return null
  if (!pathname.startsWith("/api/")) return null
  if (
    pathname === "/api/orlon/account/google" &&
    process.env.ORLON_GOOGLE_STAGING_READY !== "1"
  ) {
    return NextResponse.json(
      {
        error:
          "Google sign-in for staging is waiting for the API callback allowlist.",
        code: "staging_google_unavailable",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    )
  }
  if (READ_ONLY_WRITE.test(pathname)) return null
  return NextResponse.json(
    {
      error:
        "This staging site is read-only. Changes to live Orlon data are disabled.",
      code: "staging_read_only",
    },
    { status: 403, headers: { "Cache-Control": "no-store" } }
  )
}

export async function proxy(request: NextRequest) {
  const isDev = process.env.NODE_ENV === "development"
  const secure = process.env.NODE_ENV === "production"
  const { pathname } = request.nextUrl
  const stagingHost = isStagingHost(request)
  const publicPath = pathname.replace(/\/$/, "") || "/"
  const publicContent = PUBLIC_CONTENT.has(publicPath)
  const isRscRequest =
    request.headers.get("rsc") === "1" ||
    request.headers.has("next-router-state-tree")
  // The public shell marker belongs to this proxy, never to the caller.
  request.headers.delete("x-orlon-public")
  if (publicContent && !isRscRequest && SAFE_METHODS.has(request.method)) {
    request.headers.set("x-orlon-public", "1")
  }

  // The public canonical host is orlon.org. v3 is a deployment alias and
  // would otherwise duplicate every canonical URL.
  if (getHostname(request) === "v3.orlon.org") {
    const url = request.nextUrl.clone()
    url.protocol = "https:"
    url.host = "orlon.org"
    return NextResponse.redirect(url, 308)
  }

  // The Android webview opens /chat?app=<version>. Keep that entry point
  // working: the chat itself lives at /.
  if (pathname === "/chat" || pathname === "/chat/") {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    return NextResponse.redirect(url, 307)
  }

  // The public contact page is gone. Send old links to the app instead of a
  // dead page.
  if (pathname === "/contact" || pathname === "/contact/") {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    return NextResponse.redirect(url, 308)
  }

  // Optional defense in depth for a staging hostname. Production does not
  // set the variable, and Cloudflare Access is still the primary gate.
  const stagingGate = stagingBasicAuth(request)
  if (stagingGate) return withSecurityHeaders(stagingGate, secure, true)

  const readOnly = readOnlyBlock(request, pathname)
  if (readOnly) return withSecurityHeaders(readOnly, secure, true)

  // Admin subdomain: rewrite admin.orlon.org/* to /admin/*
  if (isAdminHost(request)) {
    // The old dashboard lived at /console. Keep the bookmark useful and send
    // it to the new console instead of rewriting it to /admin/console.
    if (pathname === "/console" || pathname === "/console/") {
      const url = request.nextUrl.clone()
      url.pathname = "/admin"
      return NextResponse.redirect(url, 307)
    }
    if (
      !pathname.startsWith("/api/") &&
      !pathname.startsWith("/_next/") &&
      !pathname.startsWith("/admin") &&
      !pathname.startsWith("/auth")
    ) {
      const url = request.nextUrl.clone()
      url.pathname = pathname === "/" ? "/admin" : `/admin${pathname}`
      const sessionResponse = await updateSession(request)
      const rewriteResponse = NextResponse.rewrite(url, {
        request,
      })
      sessionResponse.cookies.getAll().forEach((cookie) => {
        rewriteResponse.cookies.set(cookie)
      })
      rewriteResponse.headers.set(
        "Content-Security-Policy",
        contentSecurityPolicy(isDev)
      )
      return withSecurityHeaders(rewriteResponse, secure, true)
    }
  }

  // API routes: origin enforcement only. Session refresh and CSP are for pages.
  if (pathname.startsWith("/api/")) {
    const blocked = isCrossSiteWrite(request)
    return withSecurityHeaders(
      blocked
        ? NextResponse.json(
            { error: "Cross-site request blocked." },
            { status: 403 }
          )
        : NextResponse.next(),
      secure,
      true
    )
  }

  const response = withSecurityHeaders(
    await updateSession(request),
    secure,
    stagingHost || privateForRobots(pathname)
  )
  if (
    publicContent &&
    request.method === "GET" &&
    !request.headers.get("rsc") &&
    !request.headers.has("next-router-state-tree") &&
    !response.headers.has("set-cookie")
  ) {
    // Reading pages contain no account data. Browsers always revalidate;
    // Cloudflare may serve a warm copy for five minutes.
    response.headers.set(
      "Cache-Control",
      "public, max-age=0, s-maxage=300, stale-while-revalidate=600"
    )
  }

  // CSRF protection for state-changing page requests: the header must be a
  // valid token *and* match this browser's cookie.
  if (["POST", "PUT", "DELETE"].includes(request.method)) {
    const csrfCookie = request.cookies.get("csrf_token")?.value
    const headerToken = request.headers.get("x-csrf-token")

    if (
      !csrfCookie ||
      !headerToken ||
      headerToken !== csrfCookie ||
      !validateCsrfToken(headerToken)
    ) {
      return new NextResponse("Invalid CSRF token", { status: 403 })
    }
  }

  response.headers.set("Content-Security-Policy", contentSecurityPolicy(isDev))

  return response
}

export const config = {
  // API routes are included so writes get origin enforcement; static assets
  // and images are still skipped.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
