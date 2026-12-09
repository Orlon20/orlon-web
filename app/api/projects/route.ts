import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()

    if (!supabase) {
      return new Response(
        JSON.stringify({ error: "Supabase not available in this deployment." }),
        { status: 200 }
      )
    }

    const { data: authData } = await supabase.auth.getUser()

    if (!authData?.user?.id) {
      return new Response(JSON.stringify({ error: "Missing userId" }), {
        status: 400,
      })
    }

    const userId = authData.user.id

    const { name } = await request.json()

    if (typeof name !== "string" || !name.trim() || name.length > 120) {
      return NextResponse.json(
        { error: "Use a project name of 1 to 120 characters" },
        { status: 400 }
      )
    }

    const { data, error } = await supabase
      .from("projects")
      .insert({ name: name.trim(), user_id: userId })
      .select()
      .single()

    if (error) {
      console.error("Error creating project:", error)
      return NextResponse.json(
        { error: "Failed to create project" },
        { status: 500 }
      )
    }
    return NextResponse.json(data)
  } catch (err: unknown) {
    console.error("Error in projects endpoint:", err)

    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500 }
    )
  }
}

export async function GET() {
  try {
    const supabase = await createClient()

    if (!supabase) {
      return new Response(
        JSON.stringify({ error: "Supabase not available in this deployment." }),
        { status: 200 }
      )
    }

    const { data: authData } = await supabase.auth.getUser()

    const userId = authData?.user?.id
    if (!userId)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })

    if (error) {
      console.error("Error listing projects:", error)
      return NextResponse.json(
        { error: "Failed to load projects" },
        { status: 500 }
      )
    }
    return NextResponse.json(data)
  } catch (err: unknown) {
    console.error("Error in projects endpoint:", err)
    return NextResponse.json(
      { error: "Failed to load projects" },
      { status: 500 }
    )
  }
}
