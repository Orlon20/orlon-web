import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { createGuestServerClient } from "@/lib/supabase/server-guest"

/**
 * Guest profiles, created once per anonymous Supabase session.
 *
 * The id comes from an anonymous sign-in, so it must look like a UUID and the
 * response must never echo back anything else from `users`: the service-role
 * client bypasses RLS, so whatever this route returns is public to anyone who
 * knows an id. Only the id and the guest flag are ever returned.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const rl = await checkRateLimit("RATE_AUTH", `guest:${clientNetworkKey(request)}`)
  if (!rl.success) {
    return new Response(
      JSON.stringify({ error: "Too many guest sessions created. Try again shortly." }),
      { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "60" } }
    )
  }
  try {
    const { userId } = await request.json()

    if (typeof userId !== "string" || !UUID.test(userId)) {
      return new Response(JSON.stringify({ error: "Missing userId" }), {
        status: 400,
      })
    }

    const supabase = await createGuestServerClient()
    if (!supabase) {
      console.log("Supabase not enabled, skipping guest creation.")
      return new Response(
        JSON.stringify({ user: { id: userId, anonymous: true } }),
        {
          status: 200,
        }
      )
    }

    // Check if the user record already exists.
    const { data: userData } = await supabase
      .from("users")
      .select("id, anonymous")
      .eq("id", userId)
      .maybeSingle()

    if (userData) {
      return new Response(
        JSON.stringify({
          user: { id: userId, anonymous: userData.anonymous === true },
        }),
        { status: 200 }
      )
    }

    const { data, error } = await supabase
      .from("users")
      .insert({
        id: userId,
        email: `${userId}@anonymous.example`,
        anonymous: true,
        message_count: 0,
        premium: false,
        created_at: new Date().toISOString(),
      })
      .select("id")
      .single()

    if (error || !data) {
      console.error("Error creating guest user:", error)
      return new Response(
        JSON.stringify({ error: "Failed to create guest user" }),
        { status: 500 }
      )
    }

    return new Response(
      JSON.stringify({ user: { id: userId, anonymous: true } }),
      { status: 200 }
    )
  } catch (err: unknown) {
    console.error("Error in create-guest endpoint:", err)

    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500 }
    )
  }
}
