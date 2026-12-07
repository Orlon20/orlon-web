import { createClient } from "@/lib/supabase/server"
import { isAccentId, isThemeId } from "@/lib/theme"
import { NextRequest, NextResponse } from "next/server"

const NO_STORE = { "Cache-Control": "private, no-store" }

export async function GET() {
  try {
    const supabase = await createClient()

    if (!supabase) {
      return NextResponse.json(
        { error: "Database connection failed" },
        { status: 500, headers: NO_STORE }
      )
    }

    // Get the current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE }
      )
    }

    // Get the user's preferences
    const { data, error } = await supabase
      .from("user_preferences")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (error) {
      // If no preferences exist, return defaults
      if (error.code === "PGRST116") {
        return NextResponse.json(
          {
            layout: "fullscreen",
            prompt_suggestions: true,
            show_tool_invocations: true,
            show_conversation_previews: true,
            multi_model_enabled: false,
            hidden_models: [],
          },
          { headers: NO_STORE }
        )
      }

      console.error("Error fetching user preferences:", error)
      return NextResponse.json(
        { error: "Failed to fetch user preferences" },
        { status: 500, headers: NO_STORE }
      )
    }

    const appearance = data as typeof data & {
      theme?: string | null
      accent?: string | null
    }

    return NextResponse.json(
      {
        layout: data.layout,
        prompt_suggestions: data.prompt_suggestions,
        show_tool_invocations: data.show_tool_invocations,
        show_conversation_previews: data.show_conversation_previews,
        multi_model_enabled: data.multi_model_enabled,
        hidden_models: data.hidden_models || [],
        theme: appearance.theme ?? null,
        accent: appearance.accent ?? null,
      },
      { headers: NO_STORE }
    )
  } catch (error) {
    console.error("Error in user-preferences GET API:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500, headers: NO_STORE }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const supabase = await createClient()

    if (!supabase) {
      return NextResponse.json(
        { error: "Database connection failed" },
        { status: 500 }
      )
    }

    // Get the current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Parse the request body
    const body = await request.json()
    const {
      layout,
      prompt_suggestions,
      show_tool_invocations,
      show_conversation_previews,
      multi_model_enabled,
      hidden_models,
      theme,
      accent,
    } = body

    // Validate the data types
    if (
      layout !== undefined &&
      layout !== "sidebar" &&
      layout !== "fullscreen"
    ) {
      return NextResponse.json(
        { error: "layout must be sidebar or fullscreen" },
        { status: 400 }
      )
    }

    for (const flag of [
      prompt_suggestions,
      show_tool_invocations,
      show_conversation_previews,
      multi_model_enabled,
    ]) {
      if (flag !== undefined && typeof flag !== "boolean") {
        return NextResponse.json(
          { error: "Preferences must be true or false" },
          { status: 400 }
        )
      }
    }

    if (theme !== undefined && theme !== null && !isThemeId(theme)) {
      return NextResponse.json(
        { error: "theme is not recognised" },
        { status: 400 }
      )
    }

    if (accent !== undefined && accent !== null && !isAccentId(accent)) {
      return NextResponse.json(
        { error: "accent is not recognised" },
        { status: 400 }
      )
    }

    if (hidden_models !== undefined) {
      if (
        !Array.isArray(hidden_models) ||
        hidden_models.length > 500 ||
        !hidden_models.every(
          (model: unknown) => typeof model === "string" && model.length <= 160
        )
      ) {
        return NextResponse.json(
          { error: "hidden_models must be an array of model ids" },
          { status: 400 }
        )
      }
    }

    // Prepare update object with only provided fields
    const updateData: Record<string, unknown> = {}
    if (layout !== undefined) updateData.layout = layout
    if (prompt_suggestions !== undefined)
      updateData.prompt_suggestions = prompt_suggestions
    if (show_tool_invocations !== undefined)
      updateData.show_tool_invocations = show_tool_invocations
    if (show_conversation_previews !== undefined)
      updateData.show_conversation_previews = show_conversation_previews
    if (multi_model_enabled !== undefined)
      updateData.multi_model_enabled = multi_model_enabled
    if (hidden_models !== undefined) updateData.hidden_models = hidden_models
    if (theme !== undefined) updateData.theme = theme
    if (accent !== undefined) updateData.accent = accent

    // Try to update first, then insert if doesn't exist
    const { data, error } = await supabase
      .from("user_preferences")
      .upsert(
        {
          user_id: user.id,
          ...updateData,
        },
        {
          onConflict: "user_id",
        }
      )
      .select("*")
      .single()

    if (error) {
      console.error("Error updating user preferences:", error)
      return NextResponse.json(
        { error: "Failed to update user preferences" },
        { status: 500 }
      )
    }

    const appearance = data as typeof data & {
      theme?: string | null
      accent?: string | null
    }

    return NextResponse.json({
      success: true,
      layout: data.layout,
      prompt_suggestions: data.prompt_suggestions,
      show_tool_invocations: data.show_tool_invocations,
      show_conversation_previews: data.show_conversation_previews,
      multi_model_enabled: data.multi_model_enabled,
      hidden_models: data.hidden_models || [],
      theme: appearance.theme ?? null,
      accent: appearance.accent ?? null,
    })
  } catch (error) {
    console.error("Error in user-preferences PUT API:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
