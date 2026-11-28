import { d1Ready } from "@/lib/server/d1"
import { NextResponse } from "next/server"

export async function GET() {
  let storage = "local"
  try {
    storage = (await d1Ready()) ? "d1" : "local"
  } catch {
    return NextResponse.json(
      { status: "degraded", storage: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    )
  }
  return NextResponse.json(
    {
      status: "ok",
      storage,
      timestamp: new Date().toISOString(),
      uptime: typeof process.uptime === "function" ? process.uptime() : null,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  )
}
