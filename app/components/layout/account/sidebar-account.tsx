"use client"

import type { SettingsTab } from "@/app/components/layout/settings/settings-content"
import {
  NAV_ICON,
  NAV_ICON_COLOR,
  NAV_TRANSITION,
  RAIL_BUTTON,
} from "@/app/components/layout/sidebar/nav-styles"
import { RailTip } from "@/app/components/layout/sidebar/rail-tip"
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
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { GUEST_OWNER, switchLocalOwner } from "@/lib/chat-store/account-vault"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { clearGuestChatId } from "@/lib/chat-store/new-chat"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { PLAN_LABELS, useOrlonAccount } from "@/lib/orlon/account-provider"
import { hasActiveKoFiMembership } from "@/lib/orlon/billing"
import { PRIVACY_URL, TERMS_URL } from "@/lib/orlon/terms"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import {
  ArrowCircleUpIcon,
  CaretUpDownIcon,
  CreditCardIcon,
  DownloadSimpleIcon,
  GearSixIcon,
  SignInIcon,
  SignOutIcon,
  UserCircleIcon,
} from "@phosphor-icons/react"
import { ArrowUpRight, FileText, Mail, ShieldCheck, User } from "lucide-react"
import Link from "next/link"
import type { AuthMode } from "./orlon-auth-dialog"

type Variant = "sidebar" | "rail"

/** Surfaces opened from account rows. The sidebar owns and renders them. */
export type AccountSurfaces = {
  onNavigate: () => void
  openSettings: (tab?: SettingsTab) => void
  openUsage: () => void
  openAuth: (mode: AuthMode) => void
}

const ROW = `text-foreground/90 hover:bg-accent hover:text-foreground active:bg-selected focus-visible:bg-accent focus-visible:ring-ring focus-visible:ring-inset ${NAV_ICON_COLOR} flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[0.9375rem] leading-5 outline-none focus-visible:ring-[3px] max-md:h-11 pointer-coarse:h-11 max-md:rounded-xl max-md:text-[0.9375rem] max-md:leading-6 ${NAV_TRANSITION}`
// The avatar's 30px box + 6px inset puts the account name on the same 50px
// column as every nav label.
const ACCOUNT_ROW = `text-foreground/85 hover:bg-foreground/[0.055] hover:text-foreground active:bg-selected focus-visible:bg-foreground/[0.055] focus-visible:ring-ring focus-visible:ring-inset data-[state=open]:bg-foreground/[0.06] flex h-9 w-full items-center gap-2.5 rounded-[10px] pr-2.5 pl-2 text-left outline-none focus-visible:ring-[3px] pointer-coarse:h-11 ${NAV_TRANSITION}`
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

export function AccountMenu({
  variant,
  openSettings,
  onNavigate,
}: {
  variant: Variant | "header"
  openSettings: AccountSurfaces["openSettings"]
  onNavigate?: AccountSurfaces["onNavigate"]
}) {
  const { account, profile, signOut } = useOrlonAccount()
  const { resetChats } = useChats()
  const { resetMessages } = useMessages()
  if (account.state !== "signedIn") return null
  const { user } = account
  const name = profile?.name?.trim() || user.username
  const plan = user.plan ? PLAN_LABELS[user.plan] : null
  const isPaid = user.plan !== null && user.plan !== "free"
  const supporter = hasActiveKoFiMembership(user)
  const isPro = user.plan === "pro" && user.planStatus !== "expired"
  const planLine = plan
    ? user.planStatus === "expired"
      ? `${plan} plan · Expired`
      : `${plan} plan`
    : null

  const hasPremiumOutline = supporter || (isPaid && user.planStatus !== "expired")
  const avatar = (size: string) => (
    <Avatar
      supporter={hasPremiumOutline}
      className={cn(size, "ease-standard")}
    >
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
      clearGuestChatId()
      // Hide this account's chats immediately; the chat provider has already
      // vaulted them for this account, so signing back in restores them.
      await Promise.allSettled([resetChats(), resetMessages()])
      await signOut()
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- sign-out navigation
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
      <DropdownMenu modal={false}>
        {variant === "sidebar" ? (
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(ACCOUNT_ROW, "group/account")}
              aria-label={`Account menu for ${name}`}
            >
              {avatar("size-[30px]")}
              <span className="min-w-0 flex-1">
                <span className="text-foreground block truncate text-[0.9375rem] leading-5">
                  {name}
                </span>
                {planLine && (
                  <span className="text-muted-foreground block truncate text-[0.75rem] leading-4">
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
        ) : variant === "header" ? (
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Account menu for ${name}`}
              className="hover:bg-accent data-[state=open]:bg-accent focus-visible:ring-ring grid size-11 place-items-center rounded-full outline-none focus-visible:ring-[3px]"
            >
              {avatar("size-[30px]")}
            </button>
          </DropdownMenuTrigger>
        ) : (
          <RailTip label={name}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                // The expanded account row's geometry (48px tall, 6px
                // inset, 30px avatar), so the avatar doesn't move on toggle.
                className={cn(RAIL_BUTTON, "group/account h-10 p-0")}
                aria-label={`Account menu for ${name}`}
              >
                {avatar("size-[30px]")}
              </button>
            </DropdownMenuTrigger>
          </RailTip>
        )}
        <DropdownMenuContent
          className={cn(
            "rounded-2xl p-1.5 [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]]:rounded-[10px] [&_[role=menuitem]]:px-2.5 [&_[role=menuitem]]:py-2 [&_[role=menuitem]]:text-[13.5px] [&_[role=menuitem]>svg]:text-muted-foreground",
            variant === "sidebar"
              ? "w-(--radix-dropdown-menu-trigger-width) min-w-56 max-md:[&_[role=menuitem]]:h-11 max-md:[&_[role=menuitem]]:rounded-xl max-md:[&_[role=menuitem]]:text-[15px]"
              : "w-60 max-md:[&_[role=menuitem]]:min-h-11"
          )}
          side={variant === "header" ? "bottom" : variant === "rail" ? "right" : "top"}
          align={variant === "sidebar" ? "start" : "end"}
          sideOffset={10}
          collisionPadding={8}
        >
          <DropdownMenuLabel className="flex items-center gap-2.5 px-2 py-2 font-normal">
            {avatar("size-8")}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-foreground truncate text-[13.5px] font-medium leading-tight">
                  {name}
                </span>
                {plan && (
                  <span className="border-border/70 bg-muted/60 text-muted-foreground shrink-0 rounded-full border px-1.5 py-px text-[10px] font-medium leading-tight">
                    {plan}
                  </span>
                )}
              </div>
              {user.email && (
                <span className="text-muted-foreground mt-0.5 block truncate text-[11.5px] leading-tight">
                  {user.email}
                </span>
              )}
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="my-1" />
          <DropdownMenuItem
            onSelect={() => openSettings("account")}
            data-icon-motion="circle-user"
          >
            <UserCircleIcon className="size-4" />
            <span>My account</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => openSettings()}
            data-icon-motion="gear-ph"
          >
            <GearSixIcon className="size-4" />
            <span>Settings</span>
          </DropdownMenuItem>
          {!isPro && (
            <DropdownMenuItem asChild>
              <Link
                href="/upgrade"
                onNavigate={onNavigate}
                data-icon-motion={isPaid ? "credit-card" : "upgrade"}
              >
                {isPaid ? (
                  <CreditCardIcon className="size-4" />
                ) : (
                  <ArrowCircleUpIcon className="size-4" />
                )}
                <span>{isPaid ? "Manage subscription" : "Upgrade plan"}</span>
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <a href="/landing" target="_blank" rel="noopener noreferrer">
              <DownloadSimpleIcon className="size-4" />
              <span>Download apps</span>
            </a>
          </DropdownMenuItem>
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
        className="flex h-9 items-center gap-1.5 px-1.5 pointer-coarse:h-11"
        aria-busy="true"
        aria-label="Loading account"
      >
        <Skeleton className="size-[30px] shrink-0 rounded-full" />
        <Skeleton className="h-3 w-24" />
      </div>
    ) : (
      <div
        className="grid size-10 place-items-center"
        aria-busy="true"
        aria-label="Loading account"
      >
        <Skeleton className="size-6 rounded-full" />
      </div>
    )
  }

  if (account.state === "signedIn")
    return <AccountMenu variant={variant} openSettings={openSettings} onNavigate={surfaces.onNavigate} />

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

  // The rail keeps no account affordance for guests: signing in lives in the
  // header corner, so a guest avatar here only duplicated it.
  if (variant === "rail") return null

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
 * whose menu holds Sign in, Settings, Terms and Privacy. Settings needs no account.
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
  const { controls, shared, language } = useChatLanguage()
  const avatar = (
    <Avatar className="size-[30px] shrink-0">
      <AvatarFallback className="bg-muted/70 text-muted-foreground ring-border/60 ring-1 ring-inset">
        <User className="size-3.5" strokeWidth={STROKE} aria-hidden />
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
              "group/account"
            )}
            lang={language}
            aria-label={shared.guestMenu}
          >
            {avatar}
            <span className="min-w-0 flex-1">
              <span className="text-foreground block truncate text-[0.9375rem] leading-5">
                {shared.guest}
              </span>
              <span className="text-muted-foreground block truncate text-[0.75rem] leading-4">
                {shared.signedOut}
              </span>
            </span>
            <CaretUpDownIcon
              className="text-muted-icon size-4 shrink-0"
              aria-hidden="true"
            />
          </button>
        </DropdownMenuTrigger>
      ) : (
        <RailTip label={shared.guest}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                RAIL_BUTTON,
                "group/account data-[state=open]:bg-accent justify-center pl-0"
              )}
              lang={language}
              aria-label={shared.guestMenu}
            >
              {avatar}
            </button>
          </DropdownMenuTrigger>
        </RailTip>
      )}
      <DropdownMenuContent
        className={cn(
          "rounded-2xl p-1.5 [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]]:rounded-[10px] [&_[role=menuitem]]:px-2.5 [&_[role=menuitem]]:py-2 [&_[role=menuitem]]:text-[13.5px] [&_[role=menuitem]>svg]:text-muted-foreground max-md:[&_[role=menuitem]]:h-11 max-md:[&_[role=menuitem]]:rounded-xl max-md:[&_[role=menuitem]]:text-[15px]",
          variant === "sidebar"
            ? "w-(--radix-dropdown-menu-trigger-width) min-w-56"
            : "w-56"
        )}
        lang={language}
        side={variant === "sidebar" ? "top" : "right"}
        align={variant === "sidebar" ? "start" : "end"}
        sideOffset={10}
        collisionPadding={8}
      >
        <DropdownMenuItem onSelect={onSettings} data-icon-motion="gear-ph">
          <GearSixIcon className="size-4" />
          <span>{controls.settings}</span>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="group/item">
          <a href="/landing" target="_blank" rel="noopener noreferrer">
            <DownloadSimpleIcon className="size-4" />
            <span className="flex-1">{shared.download}</span>
            <ArrowUpRight className="size-3.5 opacity-35 transition-opacity group-hover/item:opacity-70" aria-hidden="true" />
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="group/item">
          <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">
            <FileText className="size-4" />
            <span className="flex-1">{controls.terms}</span>
            <ArrowUpRight className="size-3.5 opacity-35 transition-opacity group-hover/item:opacity-70" aria-hidden="true" />
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="group/item">
          <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
            <ShieldCheck className="size-4" />
            <span className="flex-1">{controls.privacy}</span>
            <ArrowUpRight className="size-3.5 opacity-35 transition-opacity group-hover/item:opacity-70" aria-hidden="true" />
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="my-1.5 opacity-60" />
        <DropdownMenuItem
          onSelect={onSignIn}
          data-icon-motion="log-in"
          className="text-foreground bg-foreground/[0.045] focus:bg-foreground/[0.09] font-medium"
        >
          <SignInIcon className="text-foreground/85 size-4" />
          <span>{shared.signIn}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
