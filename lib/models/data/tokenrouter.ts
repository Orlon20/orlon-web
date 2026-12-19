import type { ModelConfig } from "../types"

/**
 * TokenRouter (https://www.tokenrouter.com) is configured in Admin → API keys
 * and Admin → Models. Its live catalog requires a server-side key, so approved
 * models are added dynamically from the admin curation store rather than
 * shipped as a static list.
 */
export const tokenrouterModels: ModelConfig[] = []
