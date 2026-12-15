"use client"

import { OPEN_SHORTCUTS_EVENT } from "@/app/components/layout/shortcuts-dialog"
import { shortcutLabel } from "@/lib/shortcuts"
import { settingsCopy } from "@/lib/settings-copy"
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import {
  ArrowUpRight,
  FileText,
  Keyboard,
  LifeBuoy,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { Group } from "./account/shared"

const ROW =
  "group/help hover:bg-accent active:bg-selected focus-visible:bg-accent flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm transition-colors duration-(--duration-hover) outline-none"

function RowContent({
  Icon,
  label,
  trailing,
}: {
  Icon: LucideIcon
  label: string
  trailing?: React.ReactNode
}) {
  return (
    <>
      <Icon className="text-muted-icon size-[18px] shrink-0" strokeWidth={1.8} />
      <span className="flex-1 truncate font-medium">{label}</span>
      {trailing ?? (
        <ArrowUpRight
          aria-hidden
          className="text-muted-icon size-4 shrink-0"
          strokeWidth={1.8}
        />
      )}
    </>
  )
}

/** Help, legal and contact: the things a public app owes its people. */
export function AboutSettings({ onNavigate }: { onNavigate: () => void }) {
  const { controls, language } = useChatLanguage()
  const copy = settingsCopy[language]
  return (
    <div className="flex flex-col gap-6 pb-8">
      <Group label={copy.groups.Help}>
        <button
          type="button"
          className={ROW}
          onClick={() => {
            onNavigate()
            // After Settings has closed, so the two dialogs never stack.
            window.setTimeout(
              () => window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT)),
              320
            )
          }}
        >
          <RowContent
            Icon={Keyboard}
            label={copy.shortcuts}
            trailing={
              <kbd className="border-border/70 bg-muted/60 text-muted-foreground rounded-md border px-1.5 py-0.5 font-sans text-[11px]">
                {shortcutLabel(["mod", "/"])}
              </kbd>
            }
          />
        </button>
        <a className={ROW} href="mailto:support@orlon.org">
          <RowContent Icon={LifeBuoy} label={copy.support} />
        </a>
      </Group>

      <Group
        label={copy.legal}
        index={1}
        footer={controls.verify}
      >
        <Link className={ROW} href="/terms" target="_blank" rel="noopener">
          <RowContent Icon={FileText} label={controls.terms} />
        </Link>
        <Link className={ROW} href="/privacy" target="_blank" rel="noopener">
          <RowContent Icon={ShieldCheck} label={controls.privacy} />
        </Link>
      </Group>
    </div>
  )
}
