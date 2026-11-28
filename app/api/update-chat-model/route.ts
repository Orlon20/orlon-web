import { createClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { chatId, model } = await request.json()

    if (
      typeof chatId !== "string" ||
      !chatId ||
      typeof model !== "string" ||
      !model ||
      model.length > 160
    ) {
      return new Response(
        JSON.stringify({ error: "Missing chatId or model" }),
        { status: 400 }
      )
    }

    // If Supabase is not available, we still return success
    if (!supabase) {
      console.log("Supabase not enabled, skipping DB update")
      return new Response(JSON.stringify({ success: true }), { status: 200 })
    }

    const { data: authData } = await supabase.auth.getUser()
    if (!authData?.user?.id) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
      })
    }

    // Scope the write to the signed-in person as well as its id, so a loose
    // row-level policy can never let one account change another's chat model.
    const { error } = await supabase
      .from("chats")
      .update({ model })
      .eq("id", chatId)
      .eq("user_id", authData.user.id)

    if (error) {
      console.error("Error updating chat model:", error)
      return new Response(
        JSON.stringify({ error: "Failed to update chat model" }),
        { status: 500 }
      )
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
    })
  } catch (err: unknown) {
    console.error("Error in update-chat-model endpoint:", err)
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500 }
    )
  }
}
