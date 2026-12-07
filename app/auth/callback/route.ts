import { MODEL_DEFAULT } from "@/lib/config"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { createClient } from "@/lib/supabase/server"
import { createGuestServerClient } from "@/lib/supabase/server-guest"
import { NextResponse } from "next/server"

/**
 * Only a path on this site is a valid `next`.
 *
 * `//evil.example` and `https://evil.example` both leave the site when appended
 * to an origin, so anything that is not a plain absolute path becomes "/".
 */
function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/"
  try {
    const parsed = new URL(value, "http://x")
    if (parsed.host !== "x") return "/"
    return parsed.pathname + parsed.search
  } catch {
    return "/"
  }
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get("code")
  const next = safeNext(searchParams.get("next"))

  if (!isSupabaseEnabled) {
    return NextResponse.redirect(
      `${origin}/auth/error?message=${encodeURIComponent("Supabase is not enabled in this deployment.")}`
    )
  }

  if (!code) {
    return NextResponse.redirect(
      `${origin}/auth/error?message=${encodeURIComponent("Missing authentication code")}`
    )
  }

  const supabase = await createClient()
  const supabaseAdmin = await createGuestServerClient()

  if (!supabase || !supabaseAdmin) {
    return NextResponse.redirect(
      `${origin}/auth/error?message=${encodeURIComponent("Supabase is not enabled in this deployment.")}`
    )
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code)

  if (error) {
    console.error("Auth error:", error)
    return NextResponse.redirect(
      `${origin}/auth/error?message=${encodeURIComponent(error.message)}`
    )
  }

  const user = data?.user
  if (!user || !user.id || !user.email) {
    return NextResponse.redirect(
      `${origin}/auth/error?message=${encodeURIComponent("Missing user info")}`
    )
  }

  try {
    // Try to insert user only if not exists
    const { error: insertError } = await supabaseAdmin.from("users").insert({
      id: user.id,
      email: user.email,
      created_at: new Date().toISOString(),
      message_count: 0,
      premium: false,
      favorite_models: [MODEL_DEFAULT],
    })

    if (insertError && insertError.code !== "23505") {
      console.error("Error inserting user row:", insertError)
      // Without the row, usage reads fail for this account later: say so now
      // instead of redirecting into an app that will 500 on every chat.
      return NextResponse.redirect(
        `${origin}/auth/error?message=${encodeURIComponent("Couldn't finish setting up your account")}`
      )
    }
  } catch (err) {
    console.error("Unexpected user insert error:", err)
    return NextResponse.redirect(
      `${origin}/auth/error?message=${encodeURIComponent("Couldn't finish setting up your account")}`
    )
  }

  // Redirect on the origin this request arrived on: never a host header the
  // caller supplied, which would otherwise choose where the browser goes.
  return NextResponse.redirect(`${origin}${next}`)
}
