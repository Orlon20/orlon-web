import { ChatContainer } from "@/app/components/chat/chat-container"
import { noIndexMetadata } from "@/lib/seo"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { createClient } from "@/lib/supabase/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = noIndexMetadata(
  "Chat",
  "A private Orlon conversation."
)

export default async function Page() {
  if (isSupabaseEnabled) {
    const supabase = await createClient()
    if (supabase) {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData?.user) {
        redirect("/")
      }
    }
  }

  return <ChatContainer />
}
