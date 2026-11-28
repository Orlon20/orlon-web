import { fetchPlans } from "@/lib/orlon/plans-server"
import { pageMetadata } from "@/lib/seo"
import { headers } from "next/headers"
import { UpgradeView } from "./upgrade-view"

export const metadata = pageMetadata({
  title: "Plans & Pricing",
  description:
    "Orlon plans, allowances and model access. Start free or choose a plan with more usage.",
  path: "/upgrade",
})

// Plans are read live; the page is personal only through the device cookie.
export const dynamic = "force-dynamic"

export default async function Page() {
  // Rendered with the real catalog so the first paint is the finished page,
  // never a row of placeholders.
  const cookie = (await headers()).get("cookie") ?? ""
  const plans = await fetchPlans(
    new Request("http://orlon.local/api/orlon/plans", {
      headers: { cookie },
    })
  )
  return <UpgradeView initialPlans={plans} />
}
