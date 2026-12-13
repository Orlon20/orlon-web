import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

/** Scrolling workspace pages share gutters and clearance for the fixed header. */
export function WorkspacePage({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return (
    <div className={cn(
      "mx-auto w-full px-4 pt-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+1rem)] pb-16 [padding-inline-start:max(1rem,env(safe-area-inset-left))] [padding-inline-end:max(1rem,env(safe-area-inset-right))] md:px-6",
      narrow ? "max-w-[760px]" : "max-w-[1080px]"
    )}>
      {children}
    </div>
  )
}
