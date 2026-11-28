import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import { CreateImageView } from "./create-image-view"

export const metadata: Metadata = noIndexMetadata("Create")

export default function Page() {
  return <CreateImageView />
}
