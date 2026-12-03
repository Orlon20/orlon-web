import { permanentRedirect } from "next/navigation"

/** The downloads page moved to /landing; keep shared and cached links working. */
export default function DownloadRedirect() {
  permanentRedirect("/landing")
}
