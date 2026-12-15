import { createHash, randomBytes } from "node:crypto"
import http from "node:http"
import type { AddressInfo } from "node:net"
import type { AuthResult, OrlonAccount } from "../shared/types"

export interface PkceBundle {
  verifier: string
  challenge: string
  state: string
}

/**
 * Matches Orlon's `lib/orlon/code-auth.ts` constraints:
 * - verifier: 64 lowercase hex chars
 * - challenge: SHA-256(verifier) base64url (43 chars)
 * - state: 32 lowercase hex chars
 */
export function createPkceBundle(): PkceBundle {
  const verifier = randomBytes(32).toString("hex")
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  const state = randomBytes(16).toString("hex")
  return { verifier, challenge, state }
}

export function buildOrlonAuthorizeUrl(
  orlonOrigin: string,
  bundle: PkceBundle,
  port: number
): string {
  const origin = orlonOrigin.replace(/\/$/, "")
  const url = new URL(`${origin}/auth/code`)
  url.searchParams.set("challenge", bundle.challenge)
  url.searchParams.set("state", bundle.state)
  url.searchParams.set("port", String(port))
  return url.toString()
}

function callbackHtml(title: string, message: string, ok: boolean): string {
  const accent = ok ? "#38bdf8" : "#f43f5e"
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        background: #09090b;
        color: #f4f4f5;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      .card {
        max-width: 420px;
        padding: 28px 32px;
        border-radius: 18px;
        border: 1px solid rgba(255,255,255,0.1);
        background: #111115;
        text-align: center;
      }
      .dot {
        width: 12px;
        height: 12px;
        border-radius: 999px;
        background: ${accent};
        margin: 0 auto 14px;
      }
      h1 { margin: 0 0 8px; font-size: 20px; font-weight: 600; }
      p { margin: 0; color: #a1a1aa; font-size: 14px; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="dot"></div>
      <h1>${title}</h1>
      <p>${message}</p>
    </div>
  </body>
</html>`
}

export async function signInWithOrlonBrowser(opts: {
  orlonOrigin: string
  openExternal: (url: string) => Promise<void>
  timeoutMs?: number
}): Promise<AuthResult & { token?: string }> {
  const origin = opts.orlonOrigin.replace(/\/$/, "")
  const bundle = createPkceBundle()
  const timeoutMs = opts.timeoutMs ?? 120_000

  let server: http.Server | null = null
  let timer: NodeJS.Timeout | null = null

  const cleanup = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    if (server) {
      server.close()
      server = null
    }
  }

  return new Promise((resolve) => {
    let settled = false
    const finish = (result: AuthResult & { token?: string }) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(result)
    }

    server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1")
        if (reqUrl.pathname !== "/callback") {
          res.writeHead(404)
          res.end("Not found")
          return
        }
        const code = reqUrl.searchParams.get("code")?.trim() ?? ""
        const returnedState = reqUrl.searchParams.get("state")?.trim() ?? ""

        if (!code || returnedState !== bundle.state) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" })
          res.end(
            callbackHtml(
              "Sign-in cancelled",
              "The authorization state did not match. Return to Oru Skydive and try again.",
              false
            )
          )
          finish({ ok: false, error: "Sign-in verification failed (state mismatch)." })
          return
        }

        const exchangeRes = await fetch(`${origin}/api/orlon/code-auth/exchange`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ code, verifier: bundle.verifier }),
          signal: AbortSignal.timeout(15_000),
        })

        const data = (await exchangeRes.json().catch(() => ({}))) as {
          token?: string
          user?: OrlonAccount
          error?: string
        }

        if (!exchangeRes.ok || !data.token || !data.user) {
          const errMsg = data.error || `Orlon sign-in exchange failed (${exchangeRes.status}).`
          res.writeHead(401, { "Content-Type": "text/html; charset=utf-8" })
          res.end(callbackHtml("Could not complete sign-in", errMsg, false))
          finish({ ok: false, error: errMsg })
          return
        }

        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        res.end(
          callbackHtml(
            "Connected to Oru Skydive",
            `Signed in as ${data.user.username}. You can close this tab and return to Oru.`,
            true
          )
        )
        finish({ ok: true, token: data.token, account: data.user })
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unexpected sign-in error."
        res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" })
        res.end(callbackHtml("Sign-in error", msg, false))
        finish({ ok: false, error: msg })
      }
    })

    server.on("error", (err) => {
      finish({ ok: false, error: `Could not open local auth listener: ${err.message}` })
    })

    server.listen(0, "127.0.0.1", async () => {
      const addr = server?.address() as AddressInfo | null
      if (!addr) {
        finish({ ok: false, error: "Could not allocate callback port." })
        return
      }
      const authUrl = buildOrlonAuthorizeUrl(origin, bundle, addr.port)
      timer = setTimeout(() => {
        finish({
          ok: false,
          error: "Orlon browser sign-in timed out. Try signing in again.",
        })
      }, timeoutMs)

      try {
        await opts.openExternal(authUrl)
      } catch (err) {
        finish({
          ok: false,
          error:
            err instanceof Error
              ? `Could not open browser: ${err.message}`
              : "Could not open browser for Orlon sign-in.",
        })
      }
    })
  })
}
