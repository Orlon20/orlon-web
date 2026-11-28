import { d1 } from "@/lib/server/d1"
import {
  getAccountTheme,
  saveAccountTheme,
} from "@/lib/orlon/theme-store"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"
import { isAccentId, isThemeId } from "@/lib/theme"

export const dynamic = "force-dynamic"

function userId(session: Extract<Awaited<ReturnType<typeof getSession>>, { state: "signedIn" }>) {
  return session.user.created ?? session.user.username
}

export async function GET(request: Request) {
  const session = await getSession(request)
  if (session.state !== "signedIn") {
    return json({ available: false, theme: null, accent: null })
  }
  if (!(await d1())) {
    return json({ available: false, theme: null, accent: null })
  }
  const saved = await getAccountTheme(userId(session))
  return json({
    available: true,
    theme: saved?.theme ?? null,
    accent: saved?.accent ?? null,
    updatedAt: saved?.updatedAt ?? null,
  })
}

export async function PUT(request: Request) {
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  const session = await getSession(request)
  if (session.state !== "signedIn")
    return fail(401, "Sign in to sync your appearance.")

  const body = await readBody(request, 1000)
  const theme = isThemeId(body?.theme) ? body.theme : undefined
  const accent = isAccentId(body?.accent) ? body.accent : undefined
  if (!theme && !accent) return fail(422, "Choose a theme or accent.")
  if (!(await d1()))
    return fail(503, "Appearance sync isn't available in this deployment.")

  const saved = await saveAccountTheme(userId(session), { theme, accent })
  return json({
    available: true,
    theme: saved.theme,
    accent: saved.accent,
    updatedAt: saved.updatedAt,
  })
}
