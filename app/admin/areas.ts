import { sectionsFor, type AdminPermission } from "@/lib/admin/permissions"
import {
  Boxes,
  ChartNoAxesCombined,
  Flag,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react"

type Section = keyof ReturnType<typeof sectionsFor>

/** One page of an area. Its access rule is the one the page itself enforces. */
export type AdminTab = {
  title: string
  href: string
  section: Section
  ownerOnly?: boolean
  alwaysVisible?: boolean
}

export type AdminArea = {
  title: string
  icon: typeof Boxes
  tabs: AdminTab[]
}

/**
 * The console's map. Related pages share one area and switch with tabs in the header, so the sidebar lists seven
 * places instead of twelve.
 */
export const ADMIN_GROUPS: Array<{ label: string; areas: AdminArea[] }> = [
  {
    label: "Overview",
    areas: [
      {
        title: "Overview",
        icon: ChartNoAxesCombined,
        tabs: [
          { title: "Summary", href: "/admin", section: "overview" },
          {
            title: "Analytics",
            href: "/admin/analytics",
            section: "analytics",
          },
        ],
      },
    ],
  },
  {
    label: "Manage",
    areas: [
      {
        title: "Accounts",
        icon: Users,
        tabs: [
          { title: "Accounts", href: "/admin/users", section: "accounts" },
          {
            title: "Payments",
            href: "/admin/payments",
            section: "accounts",
            ownerOnly: true,
          },
        ],
      },
      {
        title: "Models",
        icon: Boxes,
        tabs: [
          { title: "Chat", href: "/admin/models", section: "models" },
          { title: "Code", href: "/admin/code-models", section: "models" },
        ],
      },
      {
        title: "Releases",
        icon: Rocket,
        tabs: [
          {
            title: "Desktop builds",
            href: "/admin/releases",
            section: "models",
          },
          {
            title: "What’s new",
            href: "/admin/whats-new",
            section: "controls",
            ownerOnly: true,
          },
        ],
      },
      {
        title: "Reports",
        icon: Flag,
        tabs: [
          {
            title: "Reports",
            href: "/admin/reports",
            section: "overview",
            ownerOnly: true,
          },
        ],
      },
    ],
  },
  {
    label: "System",
    areas: [
      {
        title: "Controls",
        icon: SlidersHorizontal,
        tabs: [
          { title: "Controls", href: "/admin/settings", section: "controls" },
          {
            title: "Diagnostics",
            href: "/admin/diagnostics",
            section: "controls",
            ownerOnly: true,
          },
          {
            title: "API keys",
            href: "/admin/keys",
            section: "controls",
            ownerOnly: true,
          },
        ],
      },
      {
        title: "Security",
        icon: ShieldCheck,
        tabs: [
          {
            title: "Security",
            href: "/admin/security",
            section: "overview",
            alwaysVisible: true,
          },
          { title: "Audit log", href: "/admin/audit", section: "audit" },
        ],
      },
    ],
  },
]

/** The groups, areas and tabs this admin can open. */
export function visibleGroups(
  isOwner: boolean,
  permissions: AdminPermission[]
) {
  const sections = sectionsFor(permissions)
  const visible = (tab: AdminTab) =>
    tab.alwaysVisible || isOwner || (!tab.ownerOnly && sections[tab.section])

  return ADMIN_GROUPS.map((group) => ({
    ...group,
    areas: group.areas
      .map((area) => ({ ...area, tabs: area.tabs.filter(visible) }))
      .filter((area) => area.tabs.length > 0),
  })).filter((group) => group.areas.length > 0)
}

/** The tab a path belongs to; the overview only matches itself, every other tab also owns its sub-pages. */
export function tabMatches(tab: AdminTab, pathname: string) {
  return tab.href === "/admin"
    ? pathname === "/admin"
    : pathname === tab.href || pathname.startsWith(`${tab.href}/`)
}

export function areaFor(pathname: string) {
  for (const group of ADMIN_GROUPS) {
    for (const area of group.areas) {
      const tab = area.tabs.find((item) => tabMatches(item, pathname))
      if (tab) return { area, tab }
    }
  }
  return undefined
}
