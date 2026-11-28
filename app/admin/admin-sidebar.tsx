"use client"

import { OrlonIcon } from "@/components/icons/orlon"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import { signOutAdmin } from "@/lib/admin/client"
import { initialsOf } from "@/lib/admin/format"
import { sectionsFor, type AdminPermission } from "@/lib/admin/permissions"
import { cn } from "@/lib/utils"
import {
  ArrowLeft,
  Boxes,
  ChartNoAxesCombined,
  ChevronUp,
  Code2,
  ExternalLink,
  Flag,
  History,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

type Section =
  | "overview"
  | "analytics"
  | "accounts"
  | "models"
  | "controls"
  | "audit"

const GROUPS: Array<{
  label: string
  items: Array<{
    title: string
    href: string
    icon: typeof LayoutDashboard
    section: Section
    ownerOnly?: boolean
  }>
}> = [
  {
    label: "Overview",
    items: [
      {
        title: "Overview",
        href: "/admin",
        icon: LayoutDashboard,
        section: "overview",
      },
      {
        title: "Analytics",
        href: "/admin/analytics",
        icon: ChartNoAxesCombined,
        section: "analytics",
      },
    ],
  },
  {
    label: "Manage",
    items: [
      {
        title: "Accounts",
        href: "/admin/users",
        icon: Users,
        section: "accounts",
      },
      {
        title: "Models",
        href: "/admin/models",
        icon: Boxes,
        section: "models",
      },
      {
        title: "Code models",
        href: "/admin/code-models",
        icon: Code2,
        section: "models",
      },
      {
        title: "Reports",
        href: "/admin/reports",
        icon: Flag,
        section: "overview",
        ownerOnly: true,
      },
    ],
  },
  {
    label: "System",
    items: [
      {
        title: "Controls",
        href: "/admin/settings",
        icon: SlidersHorizontal,
        section: "controls",
      },
      {
        title: "Audit log",
        href: "/admin/audit",
        icon: History,
        section: "audit",
      },
    ],
  },
]

export function AdminSidebar({
  admin,
  permissions,
  home,
}: {
  admin: {
    username: string
    name: string | null
    email: string | null
    image: string | null
    isOwner: boolean
  }
  permissions: AdminPermission[]
  home: string
}) {
  const pathname = usePathname() || "/admin"
  const router = useRouter()
  const { setOpenMobile } = useSidebar()
  const [signingOut, setSigningOut] = useState(false)
  const sections = sectionsFor(permissions)
  const role = admin.isOwner ? "Owner" : "Admin"
  const displayName = admin.name || `@${admin.username}`

  const groups = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => admin.isOwner || (!item.ownerOnly && sections[item.section])
    ),
  })).filter((group) => group.items.length > 0)

  const signOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOutAdmin()
      router.refresh()
    } finally {
      setSigningOut(false)
    }
  }

  useEffect(() => {
    setOpenMobile(false)
  }, [pathname, setOpenMobile])

  return (
    <Sidebar className="md:border-sidebar-border md:border-r">
      <SidebarHeader className="border-border/50 border-b p-2">
        <div className="flex h-10 items-center gap-1.5">
          <Link
            href={home}
            className="focus-visible:ring-ring hover:bg-accent/50 flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
          >
            <OrlonIcon className="text-foreground h-auto w-[22px] shrink-0" />
            <span className="text-sm font-semibold tracking-tight">Orlon</span>
            <span className="border-border/60 text-muted-foreground rounded-full border px-1.5 py-0.5 text-[9px] font-medium tracking-[0.08em] uppercase">
              Console
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setOpenMobile(false)}
            aria-label="Close admin menu"
            className="text-muted-foreground hover:text-foreground hover:bg-accent/60 focus-visible:ring-ring grid size-8 shrink-0 place-items-center rounded-lg transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] md:hidden"
          >
            <X className="size-4" strokeWidth={1.8} />
          </button>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const isActive =
                    item.href === "/admin"
                      ? pathname === "/admin"
                      : pathname.startsWith(item.href)
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={item.title}
                      >
                        <Link
                          href={item.href}
                          aria-current={isActive ? "page" : undefined}
                        >
                          <item.icon className="size-4" strokeWidth={1.8} />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Security">
                  <Link
                    href="/admin/security"
                    aria-current={
                      pathname.startsWith("/admin/security")
                        ? "page"
                        : undefined
                    }
                  >
                    <ShieldCheck className="size-4" strokeWidth={1.8} />
                    <span>Security</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-2 border-t p-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="border-border/60 bg-background/60 hover:bg-accent/30 focus-visible:ring-ring flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
            >
              <Avatar className="size-7 shrink-0">
                {admin.image ? (
                  <AvatarImage src={admin.image} alt={displayName} />
                ) : null}
                <AvatarFallback
                  className={cn(
                    "text-[10px] font-semibold",
                    admin.isOwner
                      ? "bg-foreground text-background"
                      : "bg-accent text-foreground"
                  )}
                >
                  {initialsOf(admin.name || admin.username)}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] leading-4 font-medium">
                  {displayName}
                </span>
                <span className="text-muted-foreground block truncate text-[9px] leading-4">
                  {role} · @{admin.username}
                </span>
              </span>
              <ChevronUp
                className="text-muted-foreground size-3.5 shrink-0"
                strokeWidth={1.8}
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-60">
            <DropdownMenuLabel className="py-2">
              <span className="block text-[12px] font-semibold">
                {displayName}
              </span>
              <span className="text-muted-foreground block text-[10px]">
                @{admin.username}
                {admin.email ? ` · ${admin.email}` : ""}
              </span>
              <span className="border-border/60 text-muted-foreground mt-1.5 inline-flex h-5 items-center rounded-full border px-1.5 text-[9px] font-medium">
                {role}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/admin/security" className="cursor-pointer">
                <ShieldCheck className="size-3.5" strokeWidth={1.8} />
                Security & MFA
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a
                href="https://orlon.org"
                className="cursor-pointer"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="size-3.5" strokeWidth={1.8} />
                Open Orlon
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault()
                void signOut()
              }}
              disabled={signingOut}
              className="cursor-pointer"
            >
              <LogOut className="size-3.5" strokeWidth={1.8} />
              {signingOut ? "Signing out…" : "Sign out of admin"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Open Orlon">
              <a href="https://orlon.org">
                <ArrowLeft className="size-4" strokeWidth={1.8} />
                <span>Open Orlon</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
