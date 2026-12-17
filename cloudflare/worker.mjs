import { WorkerEntrypoint } from "cloudflare:workers"
import { runWithCloudflareRequestContext } from "../.open-next/cloudflare/init.js"
import { deepSeekChatCatalog, deepSeekChatCompletion } from "./deepseek-chat.ts"

export { default } from "../.open-next/worker.js"
export * from "../.open-next/worker.js"

// This entrypoint is only reachable by the metering proxy's service binding.
export class MeteredDeepSeekChat extends WorkerEntrypoint {
  async fetch(request) {
    const path = new URL(request.url).pathname
    const handler = request.method === "GET" && path === "/catalog"
      ? () => deepSeekChatCatalog(request)
      : request.method === "POST" && path === "/completion"
        ? () => deepSeekChatCompletion(request)
        : null
    if (!handler) return new Response(null, { status: 404 })

    // The first invocation initializes OpenNext's origin for the isolate.
    const origin = this.env.ORLON_GOOGLE_WEB_ORIGIN || "https://orlon.org"
    const contextRequest = new Request(new URL(path, origin))
    return runWithCloudflareRequestContext(contextRequest, this.env, this.ctx, handler)
  }
}
