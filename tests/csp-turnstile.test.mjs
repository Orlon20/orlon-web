import assert from "node:assert/strict"
import { test } from "node:test"
import { NextRequest } from "next/server"
import { proxy } from "../proxy.ts"

function parseDirectives(csp) {
  const directives = new Map()
  for (const part of csp.split(";")) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const [name, ...values] = trimmed.split(/\s+/)
    directives.set(name, values)
  }
  return directives
}

test("page Content-Security-Policy allows Cloudflare Turnstile", async () => {
  const request = new NextRequest("https://orlon.org/")
  const response = await proxy(request)
  const csp = response.headers.get("Content-Security-Policy")
  assert.ok(csp, "expected a Content-Security-Policy header on page responses")

  const directives = parseDirectives(csp)
  for (const directive of ["script-src", "frame-src", "connect-src"]) {
    const sources = directives.get(directive) ?? []
    assert.ok(
      sources.includes("https://challenges.cloudflare.com"),
      `${directive} must allow https://challenges.cloudflare.com (got: ${sources.join(" ")})`
    )
  }
})
