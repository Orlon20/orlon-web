import { noIndexMetadata } from "@/lib/seo"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import LoginPage from "./login-page"

export const metadata: Metadata = noIndexMetadata("Sign in")

export default function AuthPage() {
  if (!isSupabaseEnabled) {
    return notFound()
  }

  return <LoginPage />
}
