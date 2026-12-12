/**
 * Live smoke check for the GPU Router integration.
 *
 *   node scripts/gpurouter-ping.mjs [catalog-model-id]
 *
 * Uses GPU_ROUTER_API_KEY / GPUROUTER_API_KEY from the environment (or
 * .env.local when present). Costs a handful of tokens on the real endpoint.
 */
import { readFileSync } from "node:fs"

function loadEnvLocal() {
  try {
    for (const line of readFileSync(".env.local", "utf8").split("\n")) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (!match) continue
      const [, key, raw] = match
      if (process.env[key] !== undefined) continue
      process.env[key] = raw.replace(/^['"]|['"]$/g, "")
    }
  } catch {
    // No .env.local — environment only.
  }
}

loadEnvLocal()

const modelId = process.argv[2] || "anthropic/claude-sonnet-5"
const { pingGpuRouter, isGpuRouterConfigured } = await import(
  "../lib/gpurouter.ts"
)

if (!isGpuRouterConfigured()) {
  console.error(
    "GPU_ROUTER_API_KEY is not set. Add it to .env.local or export it."
  )
  process.exit(1)
}

try {
  const { text, model } = await pingGpuRouter(modelId)
  console.log(`model: ${model}`)
  console.log(`reply: ${text}`)
  console.log("GPU Router ping OK")
} catch (error) {
  console.error(`GPU Router ping failed: ${error?.message ?? error}`)
  process.exit(1)
}
