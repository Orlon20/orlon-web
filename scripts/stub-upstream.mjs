/**
 * A deterministic stand-in for the Orlon upstream, for latency benchmarking.
 *
 * The real upstream answers a guest three times and then refuses, and rate
 * limits bursts of new guest sessions. That makes it impossible to take a
 * hundred samples of one category from a laptop, and it means any measured
 * second-to-second difference is the upstream's queue, not this app's code.
 *
 * This stub speaks the same contract (`/v1/auth/guest`, `/v1/chat` as SSE,
 * `/v1/models`, `/v1/auth/me`) but answers instantly and never refuses, so the
 * only latency in the measurement is the latency this repository controls:
 * request parsing, routing, prompt assembly, stream translation and the
 * response's own bookkeeping.
 *
 * Run: node scripts/stub-upstream.mjs [port]
 * Then: ORLON_API_BASE_URL=http://127.0.0.1:3300 next start
 */
import { createServer } from "node:http"
import { randomBytes } from "node:crypto"

const PORT = Number(process.argv[2] || 3300)

// Override via ORLON_STUB_TOKEN from your secret store/environment for
// deterministic runs; otherwise use an ephemeral per-process token.
// Never commit a real token value here.
const TOKEN = process.env.ORLON_STUB_TOKEN || `stub-${randomBytes(16).toString("hex")}`

// The stub answers at a fixed, plausible pace so streaming speed is stable.
const TOKENS = "Hello! This is a deterministic reply from the stub upstream, used only to measure the application's own latency.".split(
  " "
)
const TOKEN_DELAY_MS = 12

function json(response, status, body) {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
  })
  response.end(payload)
}

const server = createServer((request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host}`)

  if (request.method === "POST" && url.pathname === "/v1/auth/guest") {
    return json(response, 200, {
      token: TOKEN,
      left: 1_000_000,
    })
  }

  if (request.method === "GET" && url.pathname === "/v1/auth/me") {
    return json(response, 200, {
      username: "benchmark",
      plan: "pro",
      planStatus: "active",
      planKnown: true,
    })
  }

  if (request.method === "GET" && url.pathname === "/v1/models") {
    return json(response, 200, {
      models: [
        {
          id: "orlon/auto",
          name: "Orlon",
          description: "Stub model",
          automatic: true,
          free: true,
          guestAllowed: true,
          vision: true,
          reasoning: true,
        },
      ],
    })
  }

  if (request.method === "POST" && url.pathname === "/v1/chat") {
    // Drain the request body so the connection is not reset.
    request.resume()
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    })

    let index = 0
    let closed = false
    // The response closing is the client going away. Listening on the request
    // would fire as soon as its body ends, which is immediately.
    response.on("close", () => {
      closed = true
    })

    const tick = () => {
      if (closed) return
      if (index < TOKENS.length) {
        const piece = index === 0 ? TOKENS[0] : ` ${TOKENS[index]}`
        response.write(
          `data: ${JSON.stringify({
            choices: [{ delta: { content: piece }, finish_reason: null }],
          })}\n\n`
        )
        index++
        setTimeout(tick, TOKEN_DELAY_MS)
        return
      }
      response.write(
        `data: ${JSON.stringify({
          choices: [{ delta: {}, finish_reason: "stop" }],
          usage: { prompt_tokens: 32, completion_tokens: TOKENS.length },
        })}\n\n`
      )
      response.write("data: [DONE]\n\n")
      response.end()
    }
    tick()
    return
  }

  json(response, 404, { error: "not found" })
})

server.listen(PORT, "127.0.0.1", () => {
  console.log(`stub upstream on http://127.0.0.1:${PORT}`)
})
