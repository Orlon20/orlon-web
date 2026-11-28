import { authJson, gateFailure } from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"
import { readAudit } from "@/lib/admin/store"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.isOwner) {
    return authJson({ error: "Only the owner can read the security log." }, 403)
  }
  try {
    return authJson(await readAudit(200))
  } catch {
    return authJson(
      {
        error: "The security log could not be read. Its chain may be damaged.",
      },
      500
    )
  }
}
