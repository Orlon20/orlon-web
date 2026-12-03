import { pageMetadata } from "@/lib/seo"
import { DownloadView } from "./download-view"

export const metadata = pageMetadata({
  title: "Download Orlon",
  description:
    "Get Orlon Chat for the web and Android, and Orlon Code for Windows and Linux.",
  path: "/landing",
})

export default function DownloadPage() {
  return <DownloadView />
}
