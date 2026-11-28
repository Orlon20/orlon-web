import { fetchPlans } from "@/lib/orlon/plans-server"
import { json } from "@/lib/orlon/route-utils"

export const dynamic = "force-dynamic"

/** The plans catalog, normalised once in `lib/orlon/plans-server`. */
export async function GET(request: Request) {
  const data = await fetchPlans(request)
  return json(data ? { available: true, ...data } : { available: false })
}
