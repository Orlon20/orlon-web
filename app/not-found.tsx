import { NotFoundContent } from "@/components/layout/not-found-content"
import type { Metadata } from "next"

export const metadata: Metadata = { title: "Page not found" }

/**
 * Root 404 page styled to match Orlon's app workspace directly.
 */
export default function NotFound() {
  return <NotFoundContent />
}
