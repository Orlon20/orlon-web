import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { getAdminGate, homeFor } from "@/lib/admin/identity"
import { apiFetch, ORLON_API_BASE_URL } from "@/lib/orlon/api-client"
import { getGoogleSignInAvailability } from "@/lib/orlon/google"
import { getSession } from "@/lib/orlon/session"
import type { Metadata } from "next"
import { cookies, headers } from "next/headers"
import type { CSSProperties } from "react"
import { AdminAccessGate, type AdminGateView } from "./admin-access-gate"
import { AdminHeader } from "./admin-header"
import { AdminPermissionsProvider } from "./admin-permissions"
import { AdminReauth } from "./admin-reauth"
import { AdminSidebar } from "./admin-sidebar"

export const metadata: Metadata = {
  title: { absolute: "Orlon Console" },
  robots: { index: false, follow: false, nocache: true },
  description: "Orlon Console",
}

function gateView(
  gate: Awaited<ReturnType<typeof getAdminGate>>
): AdminGateView {
  return {
    state: gate.state as AdminGateView["state"],
    reason: gate.state === "denied" ? gate.reason : undefined,
    user: gate.user,
    mfaSource: gate.state === "mfa_required" ? gate.mfaSource : undefined,
    recoveryRemaining:
      gate.state === "mfa_required" ? gate.recoveryRemaining : undefined,
    home: gate.home,
  }
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const gate = await getAdminGate()
  if (gate.state !== "ok" || !gate.user) {
    let initialGoogle = undefined
    if (gate.state === "signedOut") {
      const h = await headers()
      const host = h.get("x-forwarded-host") || h.get("host") || ""
      const proto = h.get("x-forwarded-proto") || "https"
      const origin = host ? `${proto}://${host}` : ""
      initialGoogle = await getGoogleSignInAvailability(
        origin,
        ORLON_API_BASE_URL
      )
    }
    return (
      <AdminAccessGate gate={gateView(gate)} initialGoogle={initialGoogle} />
    )
  }

  // The admin shell gets its own sidebar state: collapsing it must not change
  // the main app's sidebar on the next visit.
  const adminSidebar = (await cookies()).get("admin_sidebar_state")?.value
  const home = homeFor(gate.permissions, gate.isOwner)
  let adminName = gate.user.name
  let adminImage = gate.user.image
  const reqHeaders = await headers()
  const orlonSession = await getSession(
    new Request("http://orlon.local/", {
      headers: { cookie: reqHeaders.get("cookie") ?? "" },
    })
  )
  if (orlonSession.state === "signedIn") {
    try {
      const reply = await apiFetch("/v1/auth/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${orlonSession.token}`,
        },
        body: JSON.stringify({ get: true }),
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      })
      if (reply.ok) {
        const data = (await reply.json().catch(() => null)) as Record<string, unknown> | null
        if (data && typeof data === "object") {
          if (typeof data.name === "string" && data.name.trim()) {
            adminName = data.name.slice(0, 24)
          }
          if (
            typeof data.image === "string" &&
            /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data.image)
          ) {
            adminImage = data.image
          } else if (typeof data.googleImage === "string" && data.googleImage.startsWith("https://")) {
            adminImage = data.googleImage
          }
        }
      }
    } catch {
      // keep session user fallback
    }
  }

  return (
    <AdminPermissionsProvider
      isOwner={gate.isOwner}
      permissions={gate.permissions}
    >
      <AdminReauth>
        <SidebarProvider
          className="orlon-app-shell bg-sidebar fixed inset-x-0 top-(--app-top,0px) isolate flex h-(--app-height,100dvh) min-h-0 w-full overflow-hidden"
          // Same rule as the app: a first visit starts collapsed.
          defaultOpen={adminSidebar === "true"}
          cookieName="admin_sidebar_state"
          style={
            {
              "--sidebar-width": "240px",
              "--sidebar-width-icon": "58px",
              "--sidebar-rail-width": "58px",
            } as CSSProperties
          }
        >
          <AdminSidebar
            admin={{
              username: gate.user.username,
              name: adminName,
              email: gate.user.email,
              image: adminImage,
              isOwner: gate.isOwner,
            }}
            permissions={gate.permissions}
            home={home}
          />
          <SidebarInset className="min-h-0 overflow-y-auto md:rounded-2xl md:border md:border-(--workspace-border) md:[box-shadow:var(--workspace-shadow)]">
            <AdminHeader home={home} />
            <div className="flex-1">
              <div className="@container mx-auto w-full max-w-7xl px-4 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-6 md:py-6">
                {children}
              </div>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </AdminReauth>
    </AdminPermissionsProvider>
  )
}
