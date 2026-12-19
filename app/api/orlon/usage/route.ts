import { json, orlonFetch } from "@/lib/orlon/route-utils"
import { getSession } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

type Period = {
  percent: number | null
  resetsAt: number | null
  known: boolean
  /** Raw counts; only surfaced for count-based quotas (pictures). */
  spent: number | null
  limit: number | null
}

// Same arithmetic as orlon.org: a sliver of use never reads 0%, and 100%
// only appears once the limit is actually reached.
function period(raw: unknown): Period {
  const value =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  const num = (x: unknown) =>
    typeof x === "number" && Number.isFinite(x) ? x : null
  const limit = num(value.limit)
  const spent = num(value.spent)
  if (limit === null || spent === null || limit < 0 || spent < 0) {
    return {
      percent: null,
      resetsAt: null,
      known: false,
      spent: null,
      limit: null,
    }
  }
  const full = limit > 0 && spent >= limit
  const percent = full
    ? 100
    : limit > 0 && spent > 0
      ? Math.max(1, Math.min(99, Math.round((spent / limit) * 100)))
      : 0
  const at =
    num(value.resetsAt) ??
    (typeof value.resetsAt === "string" ? Date.parse(value.resetsAt) : NaN)
  return {
    percent,
    resetsAt: Number.isFinite(at) ? at : null,
    known: value.known !== false,
    spent,
    limit,
  }
}

/** Today's 3D builds as count meters: used = limit − left. */
function models3d(raw: unknown) {
  const value =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  const count = (limit: unknown, left: unknown) =>
    typeof limit === "number" && typeof left === "number"
      ? period({ limit, spent: Math.max(0, limit - left), resetsAt: value.resetsAt })
      : period(null)
  return {
    high: count(value.limit, value.left),
    drafts: count(value.draftLimit, value.draftLeft),
  }
}

/** How much of this person's (or guest's) allowance is used. */
export async function GET(request: Request) {
  const session = await getSession(request)
  const token = session.state === "signedIn" ? session.token : null
  // 3D Creator has its own daily allowance (signed-in only), separate from
  // chat. Without it here, a refused build looked like a bug: the chat meters
  // showed plenty left.
  const [{ reply, data, cookies }, builds] = await Promise.all([
    orlonFetch(request, "/v1/usage", { token }),
    token
      ? orlonFetch(request, "/v1/model3d", { token }).catch(() => null)
      : Promise.resolve(null),
  ])
  if (!reply?.ok) return json({ available: false }, 200, cookies)
  const images =
    data.images && typeof data.images === "object"
      ? (data.images as Record<string, unknown>)
      : {}
  const promoModels = Array.isArray(data.promoModels)
    ? data.promoModels.flatMap((entry) => {
        if (!entry || typeof entry !== "object") return []
        const value = entry as Record<string, unknown>
        const id = typeof value.id === "string" ? value.id : ""
        if (!id) return []
        const name = typeof value.name === "string" && value.name ? value.name : id
        const base = period({
          limit: value.limit,
          spent: value.spent,
          resetsAt: value.resetsAt,
        })
        return [
          {
            ...base,
            id,
            name,
            windowHours:
              typeof value.windowHours === "number" && value.windowHours > 0
                ? value.windowHours
                : 24,
          },
        ]
      })
    : []
  const availableModels = Array.isArray(data.availableModels)
    ? data.availableModels.flatMap((entry) => {
        if (!entry || typeof entry !== "object") return []
        const value = entry as Record<string, unknown>
        const id = typeof value.id === "string" ? value.id.trim() : ""
        const maker = typeof value.maker === "string" ? value.maker.trim().toLowerCase() : ""
        if (!id || !maker) return []
        const name = typeof value.name === "string" && value.name.trim() ? value.name.trim() : id
        const makerName =
          typeof value.makerName === "string" && value.makerName.trim()
            ? value.makerName.trim()
            : maker
        return [{ id, name, maker, makerName }]
      })
    : []
  const banked = data.banked_resets_count
  const activity = data.streak as { current?: unknown; best?: unknown } | null | undefined
  const current = activity?.current
  const best = activity?.best
  const streak = token && typeof current === "number" && typeof best === "number" &&
    Number.isSafeInteger(current) && Number.isSafeInteger(best) && current >= 0 && best >= current
    ? { current, best }
    : null
  return json(
    {
      available: true,
      signedIn: Boolean(token),
      day: period(data.day),
      week: period(data.week),
      month: period(data.month),
      images: { day: period(images.day), week: period(images.week) },
      promoModels,
      availableModels,
      models3d: builds?.reply?.ok ? models3d(builds.data) : null,
      streak,
      bankedResets:
        Number.isInteger(banked) && (banked as number) >= 0
          ? (banked as number)
          : 0,
    },
    200,
    cookies
  )
}
