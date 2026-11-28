import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { getAdminGate, homeFor } from "@/lib/admin/identity"
import type { Metadata } from "next"
import { cookies } from "next/headers"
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
    return <AdminAccessGate gate={gateView(gate)} />
  }

  // The admin shell gets its own sidebar state: collapsing it must not change
  // the main app's sidebar on the next visit.
  const adminSidebar = (await cookies()).get("admin_sidebar_state")?.value
  const home = homeFor(gate.permissions, gate.isOwner)

  return (
    <AdminPermissionsProvider
      isOwner={gate.isOwner}
      permissions={gate.permissions}
    >
      <AdminReauth>
        <SidebarProvider
          defaultOpen={adminSidebar !== "false"}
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
              name: gate.user.name,
              email: gate.user.email,
              image: gate.user.image,
              isOwner: gate.isOwner,
            }}
            permissions={gate.permissions}
            home={home}
          />
          <SidebarInset>
            <AdminHeader />
            <div className="flex-1">
              <div className="mx-auto w-full max-w-6xl px-4 py-4 md:px-5 md:py-5 lg:px-6">
                {children}
              </div>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </AdminReauth>
    </AdminPermissionsProvider>
  )
}
