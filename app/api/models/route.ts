import { readUnlimitedModels } from "@/lib/admin/unlimited-store"
import { getOrlonModels, type CatalogViewer } from "@/lib/orlon/catalog"
import { getSession } from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

async function viewerFor(request: Request): Promise<CatalogViewer> {
  const session = await getSession(request)
  return session.state === "signedIn"
    ? {
        token: session.token,
        key: `${session.user.username}:${session.user.plan ?? "unconfirmed"}`,
      }
    : { token: null, key: "guest" }
}

export async function GET(request: Request) {
  const [catalog, unlimited] = await Promise.all([
    viewerFor(request).then((viewer) => getOrlonModels(false, viewer)),
    readUnlimitedModels().catch(() => ({ chat: [], weights: {} })),
  ])
  const sharedSet = new Set(unlimited.chat)
  const models = catalog.models.map((m) =>
    sharedSet.has(m.id) ? { ...m, unlimited: true } : m
  )

  return NextResponse.json(
    {
      models,
      error: catalog.error,
      fetchedAt: catalog.fetchedAt,
      stale: catalog.stale,
      source: "orlon",
    },
    {
      headers: {
        // Varies by account, so browsers must not reuse it across sign-ins.
        "Cache-Control": "private, no-store",
      },
    }
  )
}

export async function POST(request: Request) {
  // A forced refresh skips both the catalog cache and its de-duplication, so
  // it must not be a free way to hammer the Orlon API.
  const rl = await checkRateLimit(
    "RATE_API",
    `models-refresh:${clientNetworkKey(request)}`
  )
  if (!rl.success) {
    return NextResponse.json(
      { error: "Too many refreshes. Try again shortly." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    )
  }
  const [catalog, unlimited] = await Promise.all([
    viewerFor(request).then((viewer) => getOrlonModels(true, viewer)),
    readUnlimitedModels().catch(() => ({ chat: [], weights: {} })),
  ])
  const sharedSet = new Set(unlimited.chat)
  const models = catalog.models.map((m) =>
    sharedSet.has(m.id) ? { ...m, unlimited: true } : m
  )

  return NextResponse.json(
    {
      models,
      error: catalog.error,
      fetchedAt: catalog.fetchedAt,
      stale: catalog.stale,
      source: "orlon",
      refreshed: true,
    },
    {
      headers: {
        // Varies by account, so browsers must not reuse it across sign-ins.
        "Cache-Control": "private, no-store",
      },
    }
  )
}
