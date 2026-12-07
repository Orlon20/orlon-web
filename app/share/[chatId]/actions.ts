"use server"

import { isSupabaseEnabled } from "@/lib/supabase/config"
import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Publishes or unpublishes one of the signed-in person's chats and drops the
 * cached share page, so a takedown stops being public on the next visit.
 */
export async function setChatPublic(chatId: string, isPublic: boolean) {
  if (!isSupabaseEnabled || !UUID.test(chatId)) return false

  const supabase = await createClient()
  if (!supabase) return false

  const { data: authData } = await supabase.auth.getUser()
  if (!authData?.user?.id) return false

  // Scope the write to the owner as well as the id, so a loose row-level
  // policy can never let one account publish another's chat.
  const { data, error } = await supabase
    .from("chats")
    .update({ public: isPublic })
    .eq("id", chatId)
    .eq("user_id", authData.user.id)
    .select("id")

  if (error) {
    console.error("Failed to update chat visibility:", error)
    return false
  }

  if (!data?.length) return false

  revalidatePath(`/share/${chatId}`)
  return true
}
