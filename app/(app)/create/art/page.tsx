import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import { ArtCanvasView } from "./art-canvas-view"

export const metadata: Metadata = noIndexMetadata("Sketch")

export default function Page() {
  return <ArtCanvasView />
}
