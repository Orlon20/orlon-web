import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import { ProjectsView } from "./projects-view"

export const metadata: Metadata = noIndexMetadata(
  "Projects",
  "Your Orlon projects."
)

export default function Page() {
  return <ProjectsView />
}
