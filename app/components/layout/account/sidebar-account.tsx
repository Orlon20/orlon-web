"use client"

import { AppInfoTrigger } from "@/app/components/layout/app-info/app-info-trigger"
import type { SettingsTab } from "@/app/components/layout/settings/settings-content"
import {
  NAV_ICON,
  NAV_ICON_COLOR,
  NAV_TRANSITION,
  RAIL_BUTTON,
} from "@/app/components/layout/sidebar/nav-styles"
import { UserMenu } from "@/app/components/layout/user-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { GUEST_OWNER, switchLocalOwner } from "@/lib/chat-store/account-vault"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { PLAN_LABELS, useOrlonAccount } from "@/lib/orlon/account-provider"
import { PRIVACY_URL, TERMS_URL } from "@/lib/orlon/terms"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import {
  ArrowCircleUpIcon,
  CaretUpDownIcon,
  CreditCardIcon,
  GearSixIcon,
  SignInIcon,
  SignOutIcon,
  UserCircleIcon,
} from "@phosphor-icons/react"
import { FileText, Mail, ShieldCheck, User } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import type { AuthMode } from "./orlon-auth-dialog"

type Variant = "sidebar" | "rail"

/** Surfaces opened from account rows. The sidebar owns and renders them. */
export type AccountSurfaces = {
  openSettings: (tab?: SettingsTab) => void
  openUsage: () => void
  openAuth: (mode: AuthMode) => void
}

const ROW = `text-foreground/90 hover:bg-accent/45 hover:text-foreground active:bg-accent/75 focus-visible:bg-accent/45 focus-visible:ring-ring/35 focus-visible:ring-inset ${NAV_ICON_COLOR} flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[0.9375rem] leading-5 outline-none focus-visible:ring-[3px] max-md:h-11 max-md:rounded-xl max-md:text-[0.96875rem] max-md:leading-6 ${NAV_TRANSITION}`
// The avatar's 30px box + 6px inset puts the account name on the same 50px
// column as every nav label.
const ACCOUNT_ROW = `text-foreground/85 hover:bg-accent/45 hover:text-foreground active:bg-accent/75 focus-visible:bg-accent/45 focus-visible:ring-ring/35 focus-visible:ring-inset flex h-11 w-full items-center gap-1.5 rounded-[10px] pr-3 pl-1.5 text-left outline-none focus-visible:ring-[3px] max-md:h-12 max-md:rounded-xl ${NAV_TRANSITION}`
const ICON = NAV_ICON.className
const STROKE = NAV_ICON.strokeWidth

function initials(name: string) {
  const parts = name
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean)
  const letters =
    parts.length > 1
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`
      : name.trim()[0]
  return (letters || "?").toUpperCase()
}

function RailTip({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

function AccountMenu({
  variant,
  surfaces,
}: {
  variant: Variant
  surfaces: AccountSurfaces
}) {
  const { account, profile, signOut } = useOrlonAccount()
  const { resetChats } = useChats()
  const { resetMessages } = useMessages()
  const [menuOpen, setMenuOpen] = useState(false)

  if (account.state !== "signedIn") return null
  const { user } = account
  const name = profile?.name?.trim() || user.username
  const plan = user.plan ? PLAN_LABELS[user.plan] : null
  const isPaid = user.plan !== null && user.plan !== "free"
  const planLine = plan
    ? user.planStatus === "expired"
      ? `${plan} plan · Expired`
      : `${plan} plan`
    : null

  const avatar = (size: string) => (
    <Avatar className={cn(size, "ease-standard")}>
      {profile?.image && <AvatarImage src={profile.image} alt="" />}
      <AvatarFallback className="bg-accent text-foreground text-xs font-medium">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  )

  const handleSignOut = async () => {
    try {
      // Move the live store to the guest vault before the account session
      // ends. Waiting for the provider after sign-out races the reload, and
      // an interrupted switch can leave the account's chats visible.
      await switchLocalOwner(GUEST_OWNER)
      // Hide this account's chats immediately; the chat provider has already
      // vaulted them for this account, so signing back in restores them.
      await Promise.allSettled([resetChats(), resetMessages()])
      await signOut()
      window.location.assign("/")
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : "Couldn't sign out.",
        status: "error",
      })
    }
  }

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
        {variant === "sidebar" ? (
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                ACCOUNT_ROW,
                "group/account data-[state=open]:bg-accent/45"
              )}
              aria-label={`Account menu for ${name}`}
            >
              {avatar("size-[30px]")}
              <span className="min-w-0 flex-1">
                <span className="text-foreground block truncate text-[0.9375rem] leading-5 max-md:text-[1rem]">
                  {name}
                </span>
                {planLine && (
                  <span className="text-muted-foreground block truncate text-[0.75rem] leading-4 max-md:text-[0.8125rem]">
                    {planLine}
                  </span>
                )}
              </span>
              <CaretUpDownIcon
                className="text-muted-icon size-4 shrink-0"
                aria-hidden="true"
              />
            </button>
          </DropdownMenuTrigger>
        ) : (
          <RailTip label={name}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                // The expanded account row's geometry (48px tall, 6px
                // inset, 30px avatar), so the avatar doesn't move on toggle.
                className={cn(
                  RAIL_BUTTON,
                  "group/account data-[state=open]:bg-accent/45 h-10 p-0"
                )}
                aria-label={`Account menu for ${name}`}
              >
                {avatar("size-[30px]")}
              </button>
            </DropdownMenuTrigger>
          </RailTip>
        )}
        <DropdownMenuContent
          className={
            variant === "sidebar"
              ? "w-(--radix-dropdown-menu-trigger-width) min-w-56 max-md:rounded-2xl max-md:p-1.5 max-md:[&_[role=menuitem]]:h-11 max-md:[&_[role=menuitem]]:rounded-xl max-md:[&_[role=menuitem]]:text-[15px]"
              : "w-56"
          }
          side={variant === "sidebar" ? "top" : "right"}
          align={variant === "sidebar" ? "start" : "end"}
          sideOffset={6}
          collisionPadding={8}
        >
          <DropdownMenuLabel className="flex min-w-0 flex-col gap-0.5 font-normal">
            <span className="truncate text-sm font-medium">{name}</span>
            {user.email && (
              <span className="text-muted-foreground truncate text-xs">
                {user.email}
              </span>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => surfaces.openSettings("account")}
            data-icon-motion="circle-user"
          >
            <UserCircleIcon className="size-4" />
            <span>My account</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => surfaces.openSettings()}
            data-icon-motion="gear-ph"
          >
            <GearSixIcon className="size-4" />
            <span>Settings</span>
          </DropdownMenuItem>
          {isPaid ? (
            <DropdownMenuItem
              onSelect={() => surfaces.openSettings("subscription")}
              data-icon-motion="credit-card"
            >
              <CreditCardIcon className="size-4" />
              <span>Manage subscription</span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem asChild>
              <Link href="/upgrade" data-icon-motion="upgrade">
                <ArrowCircleUpIcon className="size-4" />
                <span>Upgrade plan</span>
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">
              <FileText className="size-4" />
              <span>Terms</span>
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
              <ShieldCheck className="size-4" />
              <span>Privacy Policy</span>
            </a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={handleSignOut} data-icon-motion="log-out">
            <SignOutIcon className="size-4" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

export function SidebarAccount({
  variant = "sidebar",
  surfaces,
}: {
  variant?: Variant
  surfaces: AccountSurfaces
}) {
  const { account, isInitializing } = useOrlonAccount()
  const { user: zolaUser } = useUser()
  const { openSettings, openAuth } = surfaces

  // Restoring or confirming a session: hold the space without guessing.
  if (isInitializing || account.state === "unsure") {
    return variant === "sidebar" ? (
      <div
        className="flex h-11 items-center gap-1.5 px-1.5"
        aria-busy="true"
        aria-label="Loading account"
      >
        <div className="bg-accent size-[30px] shrink-0 rounded-full" />
        <div className="bg-accent h-3 w-24 rounded" />
      </div>
    ) : (
      <div
        className="grid size-10 place-items-center"
        aria-busy="true"
        aria-label="Loading account"
      >
        <div className="bg-accent size-6 rounded-full" />
      </div>
    )
  }

  if (account.state === "signedIn")
    return <AccountMenu variant={variant} surfaces={surfaces} />

  if (account.state === "pending") {
    return (
      <>
        {variant === "sidebar" ? (
          <button
            type="button"
            className={ROW}
            onClick={() => openAuth("verify")}
          >
            <Mail className={ICON} strokeWidth={STROKE} />
            <span className="truncate">Verify your email</span>
          </button>
        ) : (
          <RailTip label="Verify your email">
            <button
              type="button"
              className={RAIL_BUTTON}
              aria-label="Verify your email"
              onClick={() => openAuth("verify")}
            >
              <Mail className={ICON} strokeWidth={STROKE} />
            </button>
          </RailTip>
        )}
      </>
    )
  }

  // Signed out of Orlon. A legacy Zola (Supabase) session still gets its menu.
  // The rail is only 52px wide, so it gets the compact avatar with its tooltip.
  if (zolaUser && !zolaUser.anonymous)
    return (
      <UserMenu
        variant={variant === "rail" ? "header" : "sidebar"}
        onOpenSettings={openSettings}
      />
    )

  return (
    <GuestMenu
      variant={variant}
      onSignIn={() => openAuth("login")}
      onSettings={() => openSettings()}
    />
  )
}

/**
 * Signed-out footer: one account row (same shape as the signed-in one)
 * whose menu holds Sign in, Settings and About. Settings needs no account.
 */
function GuestMenu({
  variant,
  onSignIn,
  onSettings,
}: {
  variant: Variant
  onSignIn: () => void
  onSettings: () => void
}) {
  const guestAvatar = (size: string, icon: string) => (
    <Avatar className={cn(size, "ease-standard")}>
      <AvatarFallback className="bg-border text-muted-icon">
        <User className={icon} strokeWidth={STROKE} />
      </AvatarFallback>
    </Avatar>
  )

  return (
    <DropdownMenu modal={false}>
      {variant === "sidebar" ? (
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              ACCOUNT_ROW,
              "group/account data-[state=open]:bg-accent/45"
            )}
            aria-label="Guest account menu"
          >
            {guestAvatar("size-[30px]", "size-4")}
            <span className="min-w-0 flex-1">
              <span className="text-foreground block truncate text-sm leading-5 max-md:text-[15px]">
                Guest
              </span>
              <span className="text-muted-foreground block truncate text-[11.5px] leading-4">
                Not signed in
              </span>
            </span>
            <CaretUpDownIcon
              className="text-muted-icon size-4 shrink-0"
              aria-hidden="true"
            />
          </button>
        </DropdownMenuTrigger>
      ) : (
        <RailTip label="Guest">
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                RAIL_BUTTON,
                "group/account data-[state=open]:bg-accent/45 justify-center pl-0"
              )}
              aria-label="Guest account menu"
            >
              {guestAvatar("size-[30px]", "size-4")}
            </button>
          </DropdownMenuTrigger>
        </RailTip>
      )}
      <DropdownMenuContent
        className={
          variant === "sidebar"
            ? "w-(--radix-dropdown-menu-trigger-width) min-w-56"
            : "w-56"
        }
        side={variant === "sidebar" ? "top" : "right"}
        align={variant === "sidebar" ? "start" : "end"}
        sideOffset={6}
        collisionPadding={8}
      >
        <DropdownMenuItem onSelect={onSignIn} data-icon-motion="log-in">
          <SignInIcon className="size-4" />
          <span>Sign in</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSettings} data-icon-motion="gear-ph">
          <GearSixIcon className="size-4" />
          <span>Settings</span>
        </DropdownMenuItem>
        <AppInfoTrigger />
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">
            <FileText className="size-4" />
            <span>Terms</span>
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
            <ShieldCheck className="size-4" />
            <span>Privacy Policy</span>
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
