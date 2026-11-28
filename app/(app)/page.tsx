import { ChatContainer } from "@/app/components/chat/chat-container"
import { JsonLd } from "@/components/seo/json-ld"
import {
  GREETING_COOKIE,
  GREETING_HISTORY_COOKIE,
  GREETING_MODE_COOKIE,
  GREETING_OFFSET_COOKIE,
  greetingForVisit,
} from "@/lib/greetings"
import { getSession } from "@/lib/orlon/session"
import { homeJsonLd, pageMetadata } from "@/lib/seo"
import { cookies, headers } from "next/headers"

export const dynamic = "force-dynamic"

export const metadata = pageMetadata({
  title: "Orlon | AI for Chat, Research, Code & Creativity",
  description:
    "Orlon is a chat-first AI workspace for research with sources, writing, code, images, 3D ideas and opportunity discovery.",
  path: "/",
  absoluteTitle: true,
})

function offsetOf(raw: string | undefined): number | null {
  if (raw === undefined || raw === "") return null
  const value = Number(raw)
  return Number.isFinite(value) && Math.abs(value) <= 900 ? value : null
}

export default async function Home() {
  const cookieStore = await cookies()
  const requestHeaders = await headers()
  const clientNavigation =
    requestHeaders.get("rsc") === "1" ||
    requestHeaders.has("next-router-state-tree")

  // Layout already resolved this session a moment ago; getSession answers
  // from its per-token cache, so the first name costs no second API call.
  const session = await getSession(
    new Request("http://orlon.local/", {
      headers: { cookie: requestHeaders.get("cookie") ?? "" },
    })
  )
  const name =
    session.state === "signedIn" || session.state === "pending"
      ? session.user.name
      : null

  const greeting = greetingForVisit({
    previousIndex: cookieStore.get(GREETING_COOKIE)?.value,
    history: cookieStore.get(GREETING_HISTORY_COOKIE)?.value,
    offsetMinutes: offsetOf(cookieStore.get(GREETING_OFFSET_COOKIE)?.value),
    mode: cookieStore.get(GREETING_MODE_COOKIE)?.value,
    name,
    clientNavigation,
  })

  return (
    <>
      <JsonLd data={homeJsonLd} />
      <ChatContainer greeting={greeting} greetingName={name} />
    </>
  )
}
