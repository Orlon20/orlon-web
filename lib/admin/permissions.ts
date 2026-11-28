/**
 * The small set of things an Orlon administrator can be trusted with. There
 * are no named ranks: the owner grants individual sections from a person's
 * profile, and every API request checks the live list.
 */

export const ADMIN_PERMISSIONS = [
  "overview.view",
  "analytics.view",
  "accounts.view",
  "accounts.manage",
  "models.view",
  "models.manage",
  "controls.view",
  "controls.manage",
  "audit.view",
] as const

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number]

export const PERMISSION_GROUPS: Array<{
  label: string
  hint?: string
  items: Array<{ key: AdminPermission; label: string; hint: string }>
}> = [
  {
    label: "Overview",
    items: [
      {
        key: "overview.view",
        label: "Overview",
        hint: "Live health, spend and activity.",
      },
      {
        key: "analytics.view",
        label: "Analytics",
        hint: "Requests, tokens, costs and reliability.",
      },
    ],
  },
  {
    label: "Accounts",
    items: [
      {
        key: "accounts.view",
        label: "View accounts",
        hint: "Search people and inspect usage.",
      },
      {
        key: "accounts.manage",
        label: "Manage accounts",
        hint: "Change plans, allowances and access.",
      },
    ],
  },
  {
    label: "Models",
    items: [
      {
        key: "models.view",
        label: "View models",
        hint: "See availability, plans and pricing across Orlon and Orlon Code.",
      },
      {
        key: "models.manage",
        label: "Manage models",
        hint: "Change access, pricing, the catalogue and Orlon Code models.",
      },
    ],
  },
  {
    label: "Platform",
    items: [
      {
        key: "controls.view",
        label: "View controls",
        hint: "See switches, pause message and announcements.",
      },
      {
        key: "controls.manage",
        label: "Manage controls",
        hint: "Pause chat, close sign-ups or publish a notice.",
      },
      {
        key: "audit.view",
        label: "Audit log",
        hint: "See the platform change history.",
      },
    ],
  },
]

const ALL = new Set<string>(ADMIN_PERMISSIONS)

export function isAdminPermission(value: unknown): value is AdminPermission {
  return typeof value === "string" && ALL.has(value)
}

export function normalizePermissions(values: unknown): AdminPermission[] {
  if (!Array.isArray(values)) return []
  return [...new Set(values.filter(isAdminPermission))]
}

/** Managing a section always includes seeing it. */
export function expandPermissions(
  values: Iterable<AdminPermission>
): Set<AdminPermission> {
  const result = new Set(values)
  if (result.has("accounts.manage")) result.add("accounts.view")
  if (result.has("models.manage")) result.add("models.view")
  if (result.has("controls.manage")) result.add("controls.view")
  return result
}

export function hasPermission(
  granted: Iterable<AdminPermission>,
  required: AdminPermission
) {
  return expandPermissions(granted).has(required)
}

export function sectionsFor(values: Iterable<AdminPermission>) {
  const granted = expandPermissions(values)
  return {
    overview: granted.has("overview.view"),
    analytics: granted.has("analytics.view"),
    accounts: granted.has("accounts.view"),
    models: granted.has("models.view"),
    controls: granted.has("controls.view"),
    audit: granted.has("audit.view"),
  }
}

export const ALL_PERMISSIONS = [...ADMIN_PERMISSIONS]

export function permissionLabel(value: AdminPermission) {
  for (const group of PERMISSION_GROUPS) {
    const item = group.items.find((entry) => entry.key === value)
    if (item) return `${group.label} · ${item.label}`
  }
  return value
}
