/**
 * Server-side Discover lookups for chat: when a message is looking for
 * opportunities, the chat route asks Discover's own plain-language search
 * (the same endpoint the Discover page uses, with the person's session and
 * device cookies, so its limits and eligibility rules apply) and hands the
 * real listings to the model and to the app. Nothing here is generated.
 */
import type { Opportunity } from "@/lib/orlon/discover"
import { categoryOf, searchTerms } from "@/lib/orlon/discover-category"
import { webFetch } from "@/lib/orlon/legacy-web"
import { deviceId, SESSION_COOKIE, sessionToken } from "@/lib/orlon/session"

/** Listings travel to the app in this message annotation. */
export type DiscoverListingsAnnotation = {
  type: "discover-listings"
  query: string
  items: Opportunity[]
}

export async function findListings(
  request: Request,
  query: string,
  limit = 6
): Promise<Opportunity[]> {
  const category = categoryOf(query)
  const q = searchTerms(query).slice(0, 200)
  if (!q) return []
  const token = sessionToken(request)
  const { device } = deviceId(request)
  try {
    const reply = await webFetch(`/api/discover/understand`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Cookie: [
          `orlon_device=${device}`,
          token ? `${SESSION_COOKIE}=${token}` : "",
        ]
          .filter(Boolean)
          .join("; "),
        "X-Orlon-Client": "web",
        "User-Agent": "Orlon-Web",
      },
      body: JSON.stringify({
        q,
        page: "1",
        size: String(limit),
        ...(category ? { category } : {}),
      }),
      cache: "no-store",
      // A slow search never holds up the answer for long.
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(7000)]),
    })
    if (!reply.ok) return []
    const data = await reply.json()
    const items: unknown = data?.items
    if (!Array.isArray(items)) return []
    return (
      (items as Opportunity[])
        .filter(
          (o) => o && typeof o.id === "string" && typeof o.title === "string"
        )
        // A relaxed search can drift into other categories; never show those
        // as matches for a category the person named.
        .filter((o) => !category || o.category === category)
        .slice(0, limit)
    )
  } catch {
    return []
  }
}

/** The compact, numbered facts the model sees (only what listings state). */
export function listingsForModel(items: Opportunity[]) {
  return items
    .map((o, i) => {
      const money = o.compensationText
      const parts = [
        `[${i + 1}] ${o.title}`,
        o.organization && `by ${o.organization}`,
        `(${o.category})`,
        o.location && `· ${o.location}`,
        o.remoteType && `· ${o.remoteType}`,
        money && `· ${money}`,
        o.deadline && `· deadline ${o.deadline.slice(0, 10)}`,
        o.reasons?.length && `· matches: ${o.reasons.slice(0, 2).join("; ")}`,
        o.summary && `\n    ${o.summary.replace(/\s+/g, " ").slice(0, 220)}`,
      ]
      return parts.filter(Boolean).join(" ")
    })
    .join("\n")
}
