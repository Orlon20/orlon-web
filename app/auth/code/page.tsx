import { validateBrowserAuthParams } from "@/lib/orlon/code-auth"
import { noIndexMetadata } from "@/lib/seo"
import type { Metadata } from "next"
import { CodeAuthView } from "./code-auth-view"

export const metadata: Metadata = noIndexMetadata("Sign in to Orlon Code")

export default async function CodeAuthPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const params = await searchParams
  const rawChallenge = Array.isArray(params.challenge)
    ? params.challenge[0]
    : params.challenge
  const rawState = Array.isArray(params.state) ? params.state[0] : params.state
  const rawPort = Array.isArray(params.port) ? params.port[0] : params.port

  const validated = validateBrowserAuthParams({
    challenge: rawChallenge,
    state: rawState,
    port: rawPort,
  })

  return (
    <CodeAuthView
      challenge={validated.ok ? validated.challenge : ""}
      state={validated.ok ? validated.state : ""}
      port={validated.ok ? validated.port : 0}
      valid={validated.ok}
    />
  )
}
