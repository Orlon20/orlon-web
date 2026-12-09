import { cleanChatTitle } from "@/lib/chat-title"
import { createChatInDb } from "./api"

// Model ids are short slugs; anything else is not worth a database round trip.
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,159}$/

export async function POST(request: Request) {
  try {
    const { userId, title, model, isAuthenticated, projectId } =
      await request.json()

    if (typeof userId !== "string" || !userId) {
      return new Response(JSON.stringify({ error: "Missing userId" }), {
        status: 400,
      })
    }

    if (
      typeof model !== "string" ||
      !MODEL_ID.test(model) ||
      (title !== undefined && typeof title !== "string") ||
      (projectId !== undefined && typeof projectId !== "string")
    ) {
      return new Response(JSON.stringify({ error: "Invalid chat request" }), {
        status: 400,
      })
    }

    // A title is the first message, not a fixed field. Truncate instead of
    // rejecting, so an older client with a long prompt still gets a chat.
    const cleanTitle =
      typeof title === "string" ? cleanChatTitle(title) : undefined

    const chat = await createChatInDb({
      userId,
      title: cleanTitle,
      model,
      isAuthenticated: isAuthenticated === true,
      projectId,
    })

    return new Response(JSON.stringify({ chat }), { status: 200 })
  } catch (err: unknown) {
    console.error("Error in create-chat endpoint:", err)

    if (err instanceof Error && err.message === "DAILY_LIMIT_REACHED") {
      return new Response(
        JSON.stringify({ error: err.message, code: "DAILY_LIMIT_REACHED" }),
        { status: 403 }
      )
    }

    if (err instanceof Error && err.message === "SUPABASE_UNAVAILABLE") {
      return new Response(
        JSON.stringify({ error: "Supabase not available in this deployment." }),
        { status: 503 }
      )
    }

    return new Response(
      JSON.stringify({
        error: (err as Error).message || "Internal server error",
      }),
      { status: 500 }
    )
  }
}
