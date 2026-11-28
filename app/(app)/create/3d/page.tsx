import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import { Create3DView } from "./create3d-view"

export const metadata: Metadata = noIndexMetadata("Create")

export default function Page() {
  return <Create3DView />
}
