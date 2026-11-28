"use client"

import {
  expandPermissions,
  type AdminPermission,
} from "@/lib/admin/permissions"
import { createContext, useContext } from "react"

type AdminPermissionsValue = {
  isOwner: boolean
  permissions: AdminPermission[]
  can: (permission: AdminPermission) => boolean
}

const AdminPermissionsContext = createContext<AdminPermissionsValue | null>(
  null
)

export function AdminPermissionsProvider({
  isOwner,
  permissions,
  children,
}: {
  isOwner: boolean
  permissions: AdminPermission[]
  children: React.ReactNode
}) {
  const granted = expandPermissions(permissions)
  const value: AdminPermissionsValue = {
    isOwner,
    permissions,
    can: (permission) => isOwner || granted.has(permission),
  }
  return (
    <AdminPermissionsContext.Provider value={value}>
      {children}
    </AdminPermissionsContext.Provider>
  )
}

export function useAdminPermissions() {
  const value = useContext(AdminPermissionsContext)
  if (!value) {
    throw new Error("useAdminPermissions must be used inside the admin shell.")
  }
  return value
}
