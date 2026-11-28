import { d1Mutate, d1Read, d1Ready } from "@/lib/server/d1"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

/**
 * Staging-only proof that the D1 binding, schema and compare-and-swap path
 * are working in the Workers runtime. It writes one harmless probe row and
 * is never enabled on a production deployment.
 */
export async function GET() {
  if (process.env.ORLON_READ_ONLY !== "1") {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }
  try {
    if (!(await d1Ready())) {
      return NextResponse.json(
        { ok: false, storage: "missing" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      )
    }
    const at = Date.now()
    const count = await d1Mutate("health-probe", { count: 0 }, (value) => {
      const next = { count: Number(value.count || 0) + 1, at }
      return { value: next, result: next.count }
    })
    const saved = await d1Read<{ count: number; at: number }>("health-probe")
    return NextResponse.json(
      {
        ok: saved?.value.count === count,
        storage: "d1",
        count,
        at: saved?.value.at ?? null,
      },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch {
    return NextResponse.json(
      { ok: false, storage: "error" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    )
  }
}
