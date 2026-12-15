import type { AdminGate } from "./identity"
import { canAdmin } from "./identity"
import type { AdminPermission } from "./permissions"

/**
 * Every endpoint behind /api/admin is mapped here. `null` means the owner
 * only; an array means any one of those permissions is enough. Unknown paths
 * are owner-only rather than accidentally public.
 */
export function requiredPermissions(
  method: string,
  path: string
): AdminPermission[] | null {
  const read = method === "GET" || method === "HEAD"

  if (path === "/stats") {
    return read ? ["overview.view", "analytics.view"] : null
  }
  if (path === "/audit") {
    return read ? ["audit.view"] : null
  }
  if (path === "/config") {
    return read ? ["models.view", "analytics.view"] : ["models.manage"]
  }
  if (path === "/models/new") {
    return read ? ["models.view", "analytics.view"] : null
  }
  if (path === "/code/models" || path.startsWith("/code/models/")) {
    return read ? ["models.view"] : ["models.manage"]
  }
  if (path.startsWith("/models/")) {
    return read ? ["models.view"] : ["models.manage"]
  }
  if (path === "/controls") {
    return read ? ["controls.view"] : ["controls.manage"]
  }
  if (
    path === "/users" ||
    path.startsWith("/users/") ||
    path.startsWith("/user/")
  ) {
    return read ? ["accounts.view", "accounts.manage"] : ["accounts.manage"]
  }
  if (path === "/usage" || path.startsWith("/usage/")) {
    return ["accounts.manage"]
  }
  // The provider keys Orlon runs on: the owner only, whatever else is granted.
  if (path === "/platform-keys" || path.startsWith("/platform-keys/")) {
    return null
  }
  if (path === "/guests/reset" || path === "/caches/clear") {
    return ["models.manage"]
  }
  return null
}

export function canUseAdminApi(
  gate: Extract<AdminGate, { state: "ok" }>,
  method: string,
  path: string
) {
  if (gate.isOwner) return true
  const required = requiredPermissions(method, path)
  if (required === null) return false
  return required.some((permission) => canAdmin(gate, permission))
}
