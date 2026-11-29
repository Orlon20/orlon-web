import {
  checkWatchlists,
  exposeWatchlists,
  readWatchlists,
  saveWatchlist,
  updateWatchlist,
  watchlistReader,
} from "@/lib/orlon/discover-watchlist-store"
import {
  isWatchlistMatchId,
  readWatchlistFilters,
  WATCHLIST_ID,
  WATCHLIST_LIMIT,
} from "@/lib/orlon/discover-watchlists"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"
import { d1 } from "@/lib/server/d1"

export const maxDuration = 30

async function handle(request: Request) {
  if (request.method === "POST") {
    const blocked = assertSameOrigin(request)
    if (blocked) return fail(403, blocked)
  }
  const session = await getSession(request)
  if (session.state === "unsure") return fail(503, "Orlon couldn’t confirm your account. Try again.")
  if (session.state !== "signedIn") return fail(401, "Sign in to save Discover searches.")
  if (!session.user.created || !(await d1())) return fail(503, "Watchlists are unavailable right now.")

  const { created, username } = session.user
  const key = `discover-watchlists:${created}:${username.toLowerCase()}`
  try {
    if (request.method === "GET") return json(exposeWatchlists(await readWatchlists(key)))

    const body = await readBody(request, 2000)
    if (!body) return fail(422, "That watchlist request couldn’t be read.")
    if (body.action === "check") {
      return json(exposeWatchlists(await checkWatchlists(key, watchlistReader(request, session.token))))
    }
    if (body.action === "save") {
      const filters = readWatchlistFilters(body.filters)
      if (!filters) return fail(422, "Choose a search or filter to save.")
      const state = await saveWatchlist(key, filters, watchlistReader(request, session.token))
      if (!state) return fail(409, `You can save up to ${WATCHLIST_LIMIT} searches.`)
      return json(exposeWatchlists(state))
    }
    if (typeof body.id !== "string" || !WATCHLIST_ID.test(body.id))
      return fail(422, "That saved search ID isn’t valid.")
    if (body.action === "remove") {
      return json(exposeWatchlists(await updateWatchlist(key, body.id)))
    }
    if (body.action === "read") {
      if (!Array.isArray(body.matches) || body.matches.length > 40 ||
        !body.matches.every(isWatchlistMatchId)) return fail(422, "That update couldn’t be read.")
      return json(exposeWatchlists(await updateWatchlist(key, body.id, body.matches)))
    }
    return fail(422, "That watchlist action isn’t available.")
  } catch {
    return fail(503, "Watchlists are unavailable right now.")
  }
}

export const GET = handle
export const POST = handle
