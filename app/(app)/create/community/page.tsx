import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import { GalleryView } from "./gallery-view"

export const metadata: Metadata = noIndexMetadata("Create")

export default function Page() {
  return <GalleryView />
}
