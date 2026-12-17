import { pageMetadata } from "@/lib/seo"
import { DownloadView } from "./download-view"

export const metadata = pageMetadata({
  title: "Download Orlon",
  description:
    "Orlon Code for Windows and Linux, and Orlon Chat for the web and Android. One account covers both.",
  path: "/landing",
})

export default function DownloadPage() {
  return <DownloadView />
}
