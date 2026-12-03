import { noIndexMetadata } from "@/lib/seo"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import LoginPage from "./login-page"

export const metadata: Metadata = noIndexMetadata("Sign in")

export default function AuthPage() {
  if (!isSupabaseEnabled) {
    // Orlon's own account dialog is the sign-in surface. The legacy Supabase
    // page must not leave a dead 404 at a link people can still type.
    return redirect("/?signin=login")
  }

  return <LoginPage />
}
