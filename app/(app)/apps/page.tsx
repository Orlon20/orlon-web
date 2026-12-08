import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import { AppsView } from "./apps-view"

export const metadata: Metadata = noIndexMetadata(
  "Apps",
  "Connect and manage external apps for Orlon Chat."
)

export default function Page() {
  return <AppsView />
}
