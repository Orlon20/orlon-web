import { prefetchDiscover } from "@/lib/orlon/discover-prefetch"
import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import { DiscoverView } from "./discover-view"

// Discover is a useful product surface, but its results are client-fetched
// and personalized. The public About and Help pages describe it without
// asking crawlers to index a thin or account-shaped page.
export const metadata: Metadata = noIndexMetadata(
  "Discover",
  "Search public jobs, internships, grants, scholarships, hackathons and events in Orlon Discover."
)

// The feed is personal only through the device cookie, so it is read per
// request rather than at build time.
export const dynamic = "force-dynamic"

export default async function Page() {
  // Read the feed here so the first paint already has counts and listings
  // instead of an empty page waiting on two client fetches.
  const { home, categories } = await prefetchDiscover()
  return <DiscoverView initialHome={home} initialCategories={categories} />
}
