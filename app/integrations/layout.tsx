import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import type { ReactNode } from "react"

export const metadata: Metadata = noIndexMetadata("Connecting an app")

export default function IntegrationsLayout({
  children,
}: {
  children: ReactNode
}) {
  return children
}
