import type { Metadata } from "next"
import { noIndexMetadata } from "@/lib/seo"
import { DiscoverView } from "./discover-view"

// Discover is a useful product surface, but its results are client-fetched
// and personalized. The public About and Help pages describe it without
// asking crawlers to index a thin or account-shaped page.
export const metadata: Metadata = noIndexMetadata(
  "Discover",
  "Search public jobs, internships, grants, scholarships, hackathons and events in Orlon Discover."
)

export default function Page() {
  return <DiscoverView />
}
