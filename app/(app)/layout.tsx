import { LayoutApp } from "@/app/components/layout/layout-app"
import { MessagesProvider } from "@/lib/chat-store/messages/provider"

/**
 * One chat shell for every app page. Keeping the message store above the
 * route means a first send that changes the address from `/` to `/c/<id>`
 * does not tear down the conversation and rebuild it from an empty list.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <MessagesProvider>
      <LayoutApp>{children}</LayoutApp>
    </MessagesProvider>
  )
}
