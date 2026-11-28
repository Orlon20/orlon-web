import { webFetch } from "@/lib/orlon/legacy-web"
import { deviceId, SESSION_COOKIE, sessionToken } from "@/lib/orlon/session"
import type { Category, HomeFeed } from "@/lib/orlon/discover"
import { headers } from "next/headers"

/**
 * The Discover feed, read on the server for the first paint.
 *
 * Discover's data lives in Orlon's web worker, and the page used to render
 * its shell, then wait for two client fetches before any listing appeared.
 * Reading the same feed here means the first paint already has the category
 * counts and the sections; the client reuses this data and only refreshes
 * when it is stale.
 *
 * A visitor with no device cookie yet gets nothing: creating one is the
 * client's job, and a page render must not set cookies. The client fetches
 * as usual in that case.
 */
export async function prefetchDiscover(): Promise<{
  home: HomeFeed | null
  categories: Category[] | null
}> {
  const requestHeaders = await headers()
  const cookieHeader = requestHeaders.get("cookie") ?? ""
  const request = new Request("http://orlon.local/", {
    headers: { cookie: cookieHeader },
  })
  const { device, fresh } = deviceId(request)
  if (fresh) return { home: null, categories: null }

  const token = sessionToken(request)
  const cookie = [
    `orlon_device=${device}`,
    token ? `${SESSION_COOKIE}=${token}` : "",
  ]
    .filter(Boolean)
    .join("; ")

  const read = async <T>(path: string): Promise<T | null> => {
    try {
      const reply = await webFetch(`/api/discover${path}`, {
        headers: {
          Accept: "application/json",
          Cookie: cookie,
          "X-Orlon-Client": "web",
          "User-Agent": "Orlon-Web",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      })
      if (!reply.ok) return null
      return (await reply.json()) as T
    } catch {
      // A slow or unreachable worker just means the client fetches instead.
      return null
    }
  }

  const [home, categories] = await Promise.all([
    read<HomeFeed>("/home"),
    read<{ categories: Category[] }>("/categories"),
  ])

  return { home, categories: categories?.categories ?? null }
}
