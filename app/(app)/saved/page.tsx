import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import { SavedView } from "./saved-view"

export const metadata: Metadata = noIndexMetadata(
  "Saved",
  "Your saved Orlon items."
)

export default function Page() {
  return <SavedView />
}
