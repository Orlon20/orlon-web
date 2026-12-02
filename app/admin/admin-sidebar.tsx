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
import { EASE_STANDARD } from "@/lib/motion"
import { motion } from "motion/react"
import {
  Boxes,
  Bug,
  ChartNoAxesCombined,
  ChevronUp,
  Code2,
  CreditCard,
  ExternalLink,
  Flag,
  History,
  LayoutDashboard,
  LogOut,
  Megaphone,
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
      {
        title: "Payments",
        href: "/admin/payments",
        icon: CreditCard,
        section: "accounts",
        ownerOnly: true,
      },
      {
        title: "What's new",
        href: "/admin/whats-new",
        icon: Megaphone,
        section: "controls",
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
        title: "Diagnostics",
        href: "/admin/diagnostics",
        icon: Bug,
        section: "controls",
        ownerOnly: true,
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
  const [avatarFailed, setAvatarFailed] = useState(false)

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
    <Sidebar variant="inset" className="bg-sidebar md:border-none">
      <SidebarHeader className="border-border/50 border-b p-2.5">
        <div className="flex h-10 items-center gap-1.5">
          <Link
            href={home}
            className="focus-visible:ring-ring hover:bg-accent active:scale-[0.98] flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 transition-[background-color,transform] duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
          >
            <OrlonIcon className="text-foreground h-auto w-[22px] shrink-0" />
            <span className="text-sm font-semibold">Orlon Admin</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpenMobile(false)}
            aria-label="Close admin menu"
            className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring grid size-8 shrink-0 place-items-center rounded-lg transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] md:hidden"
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
                    <SidebarMenuItem key={item.href} className="relative">
                      {isActive && (
                        <motion.span
                          layoutId="admin-nav-active"
                          transition={{ duration: 0.2, ease: EASE_STANDARD }}
                          className="bg-selected pointer-events-none absolute inset-0 rounded-[10px]"
                        />
                      )}
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={item.title}
                        className="relative z-10 h-9 rounded-[10px] bg-transparent transition-[color,background-color,transform] duration-(--duration-hover) hover:bg-accent/70 active:scale-[0.985] data-[active=true]:bg-transparent data-[active=true]:font-medium"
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
              <SidebarMenuItem className="relative">
                {pathname.startsWith("/admin/security") && (
                  <motion.span
                    layoutId="admin-nav-active"
                    transition={{ duration: 0.2, ease: EASE_STANDARD }}
                    className="bg-selected pointer-events-none absolute inset-0 rounded-[10px]"
                  />
                )}
                <SidebarMenuButton
                  asChild
                  isActive={pathname.startsWith("/admin/security")}
                  tooltip="Security"
                  className="relative z-10 h-9 rounded-[10px] bg-transparent transition-[color,background-color,transform] duration-(--duration-hover) hover:bg-accent/70 active:scale-[0.985] data-[active=true]:bg-transparent data-[active=true]:font-medium"
                >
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

      <SidebarFooter className="border-border/50 gap-2 border-t p-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="group/account border-border/60 bg-background/60 hover:bg-accent hover:border-border focus-visible:ring-ring flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left shadow-xs transition-[background-color,border-color,transform] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-[0.985]"
            >
              <Avatar className="size-8 shrink-0">
                {admin.image && !avatarFailed ? (
                  <AvatarImage
                    src={admin.image}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : null}
                <AvatarFallback
                  className={cn(
                    "text-[11px] font-semibold",
                    admin.isOwner
                      ? "bg-foreground text-background"
                      : "bg-accent text-foreground"
                  )}
                >
                  {initialsOf(admin.name || admin.username) || "A"}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] leading-4 font-medium">
                  {displayName}
                </span>
                <span className="text-muted-foreground block truncate text-[11px] leading-4">
                  {role} · @{admin.username}
                </span>
              </span>
              <ChevronUp
                className="text-muted-foreground ease-standard size-4 shrink-0 transition-transform duration-(--duration-hover) group-data-[state=open]/account:rotate-180"
                strokeWidth={1.8}
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            sideOffset={6}
            collisionPadding={8}
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
          >
            <DropdownMenuLabel className="flex min-w-0 flex-col gap-0.5 py-2 font-normal">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">
                  {displayName}
                </span>
                <span className="bg-muted text-muted-foreground inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[10.5px] font-medium">
                  {role}
                </span>
              </div>
              <span className="text-muted-foreground truncate text-xs">
                @{admin.username}
                {admin.email ? ` · ${admin.email}` : ""}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/admin/security" className="cursor-pointer">
                <ShieldCheck className="size-4" strokeWidth={1.8} />
                <span>Security & MFA</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a
                href="https://orlon.org"
                className="cursor-pointer"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="size-4" strokeWidth={1.8} />
                <span>Open Orlon</span>
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={(event) => {
                event.preventDefault()
                void signOut()
              }}
              disabled={signingOut}
              className="cursor-pointer"
            >
              <LogOut className="size-4" strokeWidth={1.8} />
              <span>{signingOut ? "Signing out…" : "Sign out of admin"}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
