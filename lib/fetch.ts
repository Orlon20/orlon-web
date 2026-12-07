import { API_ROUTE_CSRF } from "@/lib/routes"

/** The CSRF token from its cookie, decoded the way the server reads it. */
export function csrfToken() {
  const raw = document.cookie
    .split("; ")
    .find((c) => c.startsWith("csrf_token="))
    ?.slice("csrf_token=".length)
  if (!raw) return ""
  // The token is "random:hash"; cookies store the colon as %3A. The server
  // compares against the decoded cookie, so the header must be decoded too.
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

// The layout bootstraps the CSRF cookie on load, but that request can fail or
// race the first write. Retry lazily here: concurrent writes share one attempt,
// a failed attempt is dropped so the next call tries again, and the request
// still proceeds with an empty token if the bootstrap keeps failing.
let csrfBootstrap: Promise<void> | null = null

function ensureCsrfToken() {
  if (csrfToken()) return Promise.resolve()
  csrfBootstrap ??= fetch(API_ROUTE_CSRF)
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      csrfBootstrap = null
    })
  return csrfBootstrap
}

export async function fetchClient(input: RequestInfo, init?: RequestInit) {
  if (!csrfToken()) await ensureCsrfToken()
  return fetch(input, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      "x-csrf-token": csrfToken(),
      "Content-Type": "application/json",
    },
  })
}
