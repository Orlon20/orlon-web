import { LayoutApp } from "@/app/components/layout/layout-app"
import { NotFoundView } from "@/app/components/layout/not-found-view"
import { MessagesProvider } from "@/lib/chat-store/messages/provider"
import type { Metadata } from "next"

export const metadata: Metadata = { title: "Page not found · Orlon" }

export default function NotFound() {
  return (
    <MessagesProvider>
      <LayoutApp>
        <NotFoundView />
      </LayoutApp>
    </MessagesProvider>
  )
}
