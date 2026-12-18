import { updateSession } from "@/utils/supabase/middleware"
import { NextRequest, NextResponse } from "next/server"
import { validateCsrfToken } from "./lib/csrf"
import { DISCORD_URL } from "./lib/seo"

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
  "Permissions-Policy":
    "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), serial=(), display-capture=(), browsing-topics=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
}

function withSecurityHeaders(
  response: NextResponse,
  secure: boolean,
  noindex = false,
  denyFraming = false
) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(name, value)
  }
  if (denyFraming) {
    response.headers.set("X-Frame-Options", "DENY")
  }
  if (noindex) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow")
  }
  if (secure) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains"
    )
  }
  return response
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
    pathname === "/integrations" ||
    pathname.startsWith("/integrations/") ||
    pathname === "/chat"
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
function contentSecurityPolicy(isDev: boolean, denyFraming = false): string {
  const supabase = supabaseOrigin()
  // The browser client subscribes to Supabase Realtime, which opens a
  // WebSocket to the project host. Allow that exact host rather than `wss:`.
  const supabaseRealtime = supabase ? supabase.replace(/^https:/, "wss:") : ""
  // Cloudflare Web Analytics injects its beacon from static.cloudflareinsights.com
  // and reports to cloudflareinsights.com; without both, the CSP blocked it and
  // analytics recorded nothing. Cloudflare Turnstile on the sign-up form loads
  // its script, challenge iframe, and API calls from challenges.cloudflare.com.
  const script = isDev
    ? "'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com https://challenges.cloudflare.com"
    : "'self' 'unsafe-inline' https://static.cloudflareinsights.com https://challenges.cloudflare.com"
  const connect = [
    "'self'",
    ...(isDev ? ["wss:"] : []),
    "https://api.openai.com",
    "https://api.mistral.ai",
    "https://api.supabase.com",
    supabase,
    supabaseRealtime,
    "https://api.github.com",
    "https://cloudflareinsights.com",
    "https://challenges.cloudflare.com",
  ]
    .filter(Boolean)
    .join(" ")
  return [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    // Read-aloud plays a same-origin WAV from a short-lived blob URL.
    "media-src 'self' blob:",
    "img-src 'self' data: https: blob:",
    `connect-src ${connect}`,
    "frame-src 'self' https://challenges.cloudflare.com",
    `frame-ancestors ${denyFraming ? "'none'" : "'self'"}`,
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

export async function proxy(request: NextRequest) {
  const isDev = process.env.NODE_ENV === "development"
  const secure = process.env.NODE_ENV === "production"
  const { pathname } = request.nextUrl
  const publicPath = pathname.replace(/\/$/, "") || "/"
  const publicContent = PUBLIC_CONTENT.has(publicPath)
  const adminFraming =
    isAdminHost(request) ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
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
    return withSecurityHeaders(NextResponse.redirect(url, 308), secure)
  }

  // The Android webview opens /chat?app=<version>. Keep that entry point
  // working: the chat itself lives at /.
  if (pathname === "/chat" || pathname === "/chat/") {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    return withSecurityHeaders(NextResponse.redirect(url, 307), secure)
  }

  // The public contact page is gone. Old links, including Orlon Code's help
  // link in earlier builds, go to the Discord where people report bugs.
  if (pathname === "/contact" || pathname === "/contact/") {
    return withSecurityHeaders(NextResponse.redirect(DISCORD_URL, 307), secure)
  }

  // Admin subdomain: rewrite admin.orlon.org/* to /admin/*
  if (isAdminHost(request)) {
    // The old dashboard lived at /console. Keep the bookmark useful and send
    // it to the new console instead of rewriting it to /admin/console.
    if (pathname === "/console" || pathname === "/console/") {
      const url = request.nextUrl.clone()
      url.pathname = "/admin"
      return withSecurityHeaders(
        NextResponse.redirect(url, 307),
        secure,
        false,
        true
      )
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
        contentSecurityPolicy(isDev, true)
      )
      return withSecurityHeaders(rewriteResponse, secure, true, true)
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
      true,
      adminFraming
    )
  }

  const response = withSecurityHeaders(
    await updateSession(request),
    secure,
    privateForRobots(pathname),
    adminFraming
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
  // valid token *and* match this browser's cookie. Next server actions cannot
  // send that header; Next validates their Origin/Host itself and their action
  // id is unguessable, so they are left to that check.
  const isServerAction = request.headers.has("next-action")
  if (
    !isServerAction &&
    ["POST", "PUT", "DELETE", "PATCH"].includes(request.method)
  ) {
    const csrfCookie = request.cookies.get("csrf_token")?.value
    const headerToken = request.headers.get("x-csrf-token")

    if (
      !csrfCookie ||
      !headerToken ||
      headerToken !== csrfCookie ||
      !validateCsrfToken(headerToken)
    ) {
      return withSecurityHeaders(
        new NextResponse("Invalid CSRF token", { status: 403 }),
        secure,
        false,
        adminFraming
      )
    }
  }

  response.headers.set(
    "Content-Security-Policy",
    contentSecurityPolicy(isDev, adminFraming)
  )

  return response
}

export const config = {
  // API routes are included so writes get origin enforcement; known static
  // assets are skipped by exact path. Suffix-based exclusions are avoided
  // because they also match dynamic HTML routes such as /c/<id>.png.
  matcher: [
    "/((?!_next/static|_next/image|(?:favicon\\.ico|apple-icon\\.png|banner_forest\\.jpg|banner_ocean\\.jpg|downloads/orlon\\.apk|icon-192\\.png|icon-512\\.png|landing/hero-horizon\\.jpg|landing/real-orlon-chat\\.png|landing/real-orlon-code\\.png|llms\\.txt|og-orlon\\.jpg|orlon-code-icon\\.png|orlon-mark\\.svg|orlon-wordmark\\.svg)$).*)",
  ],
}
