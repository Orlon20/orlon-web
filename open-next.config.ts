import { defineCloudflareConfig } from "@opennextjs/cloudflare"
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache"

// The staging Worker keeps Next's incremental cache in the existing
// account's KV namespace, not on a personal machine or a local disk.
export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
})
