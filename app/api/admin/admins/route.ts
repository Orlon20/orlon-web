import { authJson, gateFailure } from "@/lib/admin/auth-response"
import { getAdminGate, ownerAccountIds } from "@/lib/admin/identity"
import { normalizePermissions } from "@/lib/admin/permissions"
import { sameOrigin } from "@/lib/admin/request"
import { adminApi, AdminApiError, ownerApiKey } from "@/lib/admin/server"
import {
  deleteSessionsForAdmin,
  isRecentAdminAuth,
} from "@/lib/admin/session-store"
import {
  appendAudit,
  getGrant,
  listGrants,
  removeGrant,
  setGrant,
} from "@/lib/admin/store"
import type { AdminUser } from "@/lib/admin/types"

export const dynamic = "force-dynamic"

async function requireOwner(request: Request) {
  if (!sameOrigin(request)) {
    return {
      error: authJson({ error: "Open the admin console to continue." }, 403),
    }
  }
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return { error: authJson(failure.body, failure.status) }
  if (gate.state !== "ok" || !gate.user || !gate.isOwner) {
    return {
      error: authJson(
        { error: "Only the owner can manage administrator access." },
        403
      ),
    }
  }
  return { gate }
}

export async function GET(request: Request) {
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.isOwner) {
    return authJson(
      { error: "Only the owner can manage administrator access." },
      403
    )
  }
  const id = new URL(request.url).searchParams.get("id")
  if (id) {
    if (!/^\d{10,16}$/.test(id)) {
      return authJson({ error: "That account ID is not valid." }, 400)
    }
    return authJson({
      owner: ownerAccountIds().has(id),
      admin: await getGrant(id),
    })
  }
  return authJson({
    admins: await listGrants(),
    owners: [...ownerAccountIds()],
  })
}

export async function POST(request: Request) {
  const checked = await requireOwner(request)
  if (checked.error) return checked.error
  const gate = checked.gate
  if (!gate || gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }
  if (!isRecentAdminAuth(gate.session)) {
    return authJson(
      {
        error: "Confirm your authenticator code to continue.",
        code: "reauth_required",
      },
      403
    )
  }

  const body = (await request.json().catch(() => null)) as {
    accountId?: unknown
    username?: unknown
    permissions?: unknown
  } | null
  const accountId =
    typeof body?.accountId === "string" ? body.accountId.trim() : ""
  const username =
    typeof body?.username === "string" ? body.username.trim().toLowerCase() : ""
  const permissions = normalizePermissions(body?.permissions)
  if (!/^\d{10,16}$/.test(accountId)) {
    return authJson({ error: "That account ID is not valid." }, 400)
  }
  if (!/^[a-z0-9_.]{3,24}$/.test(username)) {
    return authJson({ error: "That username is not valid." }, 400)
  }
  if (!permissions.length) {
    return authJson({ error: "Choose at least one section." }, 400)
  }
  if (ownerAccountIds().has(accountId)) {
    return authJson(
      { error: "The configured owner always has full access." },
      400
    )
  }

  let account: AdminUser
  try {
    account = await adminApi<AdminUser>(
      ownerApiKey(),
      `/user/${encodeURIComponent(username)}`
    )
  } catch (error) {
    return authJson(
      {
        error:
          error instanceof AdminApiError
            ? error.message
            : "That account could not be checked.",
      },
      error instanceof AdminApiError && error.status === 404 ? 404 : 503
    )
  }
  if (String(account.created ?? "") !== accountId) {
    return authJson(
      { error: `That account ID doesn’t match @${username}.` },
      400
    )
  }

  const grant = await setGrant({
    id: accountId,
    username,
    name: account.name ?? null,
    email: account.email ?? null,
    permissions,
    grantedBy: gate.user.username,
  })
  await appendAudit({
    actorId: String(gate.user.created),
    actorUsername: gate.user.username,
    action: "admin.granted",
    target: `@${username}`,
    detail: { accountId, permissions },
  })
  return authJson({ ok: true, admin: grant })
}

export async function PUT(request: Request) {
  const checked = await requireOwner(request)
  if (checked.error) return checked.error
  const gate = checked.gate
  if (!gate || gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }
  if (!isRecentAdminAuth(gate.session)) {
    return authJson(
      {
        error: "Confirm your authenticator code to continue.",
        code: "reauth_required",
      },
      403
    )
  }

  const url = new URL(request.url)
  const id = url.searchParams.get("id") || ""
  if (!/^\d{10,16}$/.test(id)) {
    return authJson({ error: "That account ID is not valid." }, 400)
  }
  if (ownerAccountIds().has(id)) {
    return authJson(
      { error: "The configured owner always has full access." },
      400
    )
  }
  const existing = await getGrant(id)
  if (!existing) return authJson({ error: "That account has no access." }, 404)

  const body = (await request.json().catch(() => null)) as {
    permissions?: unknown
  } | null
  const permissions = normalizePermissions(body?.permissions)
  if (!permissions.length) {
    await removeGrant(id)
    await deleteSessionsForAdmin(id)
    await appendAudit({
      actorId: String(gate.user.created),
      actorUsername: gate.user.username,
      action: "admin.revoked",
      target: `@${existing.username}`,
      detail: { accountId: id },
    })
    return authJson({ ok: true, admin: null })
  }

  const grant = await setGrant({
    id,
    username: existing.username,
    name: existing.name,
    email: existing.email,
    permissions,
    grantedBy: gate.user.username,
  })
  await appendAudit({
    actorId: String(gate.user.created),
    actorUsername: gate.user.username,
    action: "admin.updated",
    target: `@${existing.username}`,
    detail: { accountId: id, permissions },
  })
  return authJson({ ok: true, admin: grant })
}

export async function DELETE(request: Request) {
  const checked = await requireOwner(request)
  if (checked.error) return checked.error
  const gate = checked.gate
  if (!gate || gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }
  if (!isRecentAdminAuth(gate.session)) {
    return authJson(
      {
        error: "Confirm your authenticator code to continue.",
        code: "reauth_required",
      },
      403
    )
  }
  const id = new URL(request.url).searchParams.get("id") || ""
  if (!/^\d{10,16}$/.test(id)) {
    return authJson({ error: "That account ID is not valid." }, 400)
  }
  if (ownerAccountIds().has(id)) {
    return authJson(
      { error: "The configured owner always has full access." },
      400
    )
  }
  const existing = await getGrant(id)
  if (!existing) return authJson({ error: "That account has no access." }, 404)
  await removeGrant(id)
  await deleteSessionsForAdmin(id)
  await appendAudit({
    actorId: String(gate.user.created),
    actorUsername: gate.user.username,
    action: "admin.revoked",
    target: `@${existing.username}`,
    detail: { accountId: id },
  })
  return authJson({ ok: true })
}
