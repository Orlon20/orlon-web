"use client"

import { Header } from "@/app/components/layout/header"
import { AppSidebar } from "@/app/components/layout/sidebar/app-sidebar"

export function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    // Pinned to the visible viewport (lib/viewport.ts), so the keyboard
    // shrinks the app instead of covering it or scrolling the page away.
    <div className="bg-background fixed inset-x-0 top-(--app-top,0px) flex h-(--app-height,100dvh) w-full overflow-hidden">
      <a
        href="#main-content"
        className="bg-foreground text-background focus-visible:ring-ring sr-only z-[60] rounded-md px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:outline-none focus-visible:ring-[3px]"
      >
        Skip to chat
      </a>
      <AppSidebar />
      <main
        id="main-content"
        tabIndex={-1}
        className="@container relative h-full w-0 flex-shrink flex-grow overflow-y-auto scroll-auto outline-none"
      >
        <Header />
        {children}
      </main>
    </div>
  )
}
