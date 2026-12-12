import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import type { ReactNode } from "react"

export const metadata: Metadata = noIndexMetadata(
  "Couldn't sign you in",
  "That sign-in didn't finish. Try again."
)

export default function AuthErrorLayout({ children }: { children: ReactNode }) {
  return children
}
