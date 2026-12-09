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
import { type AdminPermission } from "@/lib/admin/permissions"
import { tabMatches, visibleGroups } from "./areas"
import { cn } from "@/lib/utils"
import { EASE_STANDARD } from "@/lib/motion"
import { motion, useReducedMotion } from "motion/react"
import {
  ChevronUp,
  ExternalLink,
  LogOut,
  ShieldCheck,
  X,
} from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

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
  const reducedMotion = useReducedMotion()
  const [signingOut, setSigningOut] = useState(false)
  const role = admin.isOwner ? "Owner" : "Admin"
  const displayName = admin.name || `@${admin.username}`
  const [avatarFailed, setAvatarFailed] = useState(false)

  const groups = visibleGroups(admin.isOwner, permissions)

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
            <OrlonIcon className="text-foreground size-[18px] shrink-0" />
            <span className="text-sm font-semibold">Orlon Console</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpenMobile(false)}
            aria-label="Close admin menu"
            className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring grid size-8 shrink-0 place-items-center rounded-lg transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-md:size-11 pointer-coarse:size-11 md:hidden"
          >
            <X className="size-4" strokeWidth={1.8} />
          </button>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-1 py-2">
        {groups.map((group) => (
          <SidebarGroup key={group.label} className="py-1.5">
            <SidebarGroupLabel className="text-muted-foreground/70 h-7 pointer-coarse:min-h-11 px-2.5 text-xs font-medium">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {group.areas.map((area) => {
                  const isActive = area.tabs.some((tab) =>
                    tabMatches(tab, pathname)
                  )
                  return (
                    <SidebarMenuItem key={area.title} className="relative">
                      {isActive && (
                        <motion.span
                          layoutId={reducedMotion ? undefined : "admin-nav-active"}
                          transition={
                            reducedMotion
                              ? { duration: 0 }
                              : { duration: 0.2, ease: EASE_STANDARD }
                          }
                          className="bg-selected border-border/55 pointer-events-none absolute inset-0 rounded-[10px] border"
                        />
                      )}
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={area.title}
                        className="relative z-10 h-9 rounded-[10px] bg-transparent transition-[color,background-color,transform] duration-(--duration-hover) hover:bg-accent/70 active:scale-[0.985] data-[active=true]:bg-transparent data-[active=true]:font-medium max-md:min-h-11 pointer-coarse:min-h-11"
                      >
                        <Link
                          href={area.tabs[0].href}
                          aria-current={isActive ? "page" : undefined}
                        >
                          <area.icon className="size-4" strokeWidth={1.8} />
                          <span>{area.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-border/50 gap-2 border-t p-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="group/account border-border/60 bg-card/75 hover:bg-accent hover:border-border focus-visible:ring-ring flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-[background-color,border-color,transform] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-[0.985]"
            >
              <Avatar className="size-8 pointer-coarse:size-11 shrink-0">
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
