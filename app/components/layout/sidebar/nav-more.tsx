"use client"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { ArrowUpRight, Check, Ellipsis } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { MORE_NAV } from "./create-nav"
import { NAV_ICON } from "./nav-styles"
import { RailTip } from "./rail-tip"

/**
 * The "More" row: destinations people open now and then. It opens beside the
 * sidebar on desktop and under the row on phones, and it reads as selected
 * while one of its pages is open, so you never lose your place.
 */
export function NavMore({
  pathname,
  className,
  activeClassName,
  isMobile = false,
  iconOnly = false,
  onNavigate,
}: {
  pathname: string
  className: string
  activeClassName: string
  isMobile?: boolean
  iconOnly?: boolean
  onNavigate?: () => void
}) {
  const router = useRouter()
  const { controls, shared, language } = useChatLanguage()
  const current = MORE_NAV.find((item) => item.href === pathname)
  const label = current ? `${shared.more}: ${current.label}` : shared.more
  const trigger = (
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        lang={language}
        aria-label={label}
        className={cn(
          className,
          "aria-expanded:bg-accent aria-expanded:text-foreground",
          current && activeClassName
        )}
      >
        <Ellipsis {...NAV_ICON} className={cn(NAV_ICON.className, "orlon-more-dots")} />
        {!iconOnly && <span className="truncate">{shared.more}</span>}
      </button>
    </DropdownMenuTrigger>
  )

  return (
    <DropdownMenu
      modal={isMobile}
      onOpenChange={(open) => {
        // Opening it is a strong hint one of these pages is next.
        if (open)
          for (const item of MORE_NAV)
            if (!item.external && item.href !== pathname)
              router.prefetch(item.href)
      }}
    >
      {iconOnly ? <RailTip label={label}>{trigger}</RailTip> : trigger}
      <DropdownMenuContent
        side={isMobile ? "bottom" : "right"}
        align="start"
        sideOffset={isMobile ? 4 : 10}
        collisionPadding={8}
        className="w-52"
      >
        {MORE_NAV.map(({ href, label, Icon, external }, index) => (
          <DropdownMenuItem
            key={href}
            asChild
            className="orlon-menu-cascade h-9 gap-3 pointer-coarse:h-11"
            style={{ animationDelay: `${30 + index * 35}ms` }}
          >
            {external ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${label} (${controls.newTab})`}
                onClick={onNavigate}
              >
                <Icon {...NAV_ICON} />
                <span className="flex-1 truncate">{label}</span>
                <ArrowUpRight className="text-muted-foreground size-3.5" strokeWidth={1.8} />
              </a>
            ) : (
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={href === pathname ? "page" : undefined}
              >
                <Icon {...NAV_ICON} />
                <span className="flex-1 truncate">{label}</span>
                {href === pathname && <Check className="size-4" strokeWidth={1.8} />}
              </Link>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
