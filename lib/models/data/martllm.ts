import { createMartLLM } from "@/lib/martllm"
import type { ModelConfig } from "../types"

/**
 * Models served through MartLLM (https://api.martllm.com/v1).
 *
 * Ids are namespaced `martllm:<catalogId>` so a MartLLM route never
 * collides with the same model reached directly or via GPU Router.
 *
 * Entries are added manually: copy the shape from
 * lib/models/data/gpurouter.ts, set `provider: "MartLLM"` /
 * `providerId: "martllm"`, and verify the catalog id + price against
 * GET https://api.martllm.com/v1/models before adding.
 *
 * A per-user BYOK key (Settings, provider `martllm`) takes precedence;
 * otherwise the dashboard-saved platform key (/admin/keys) or
 * MARTLLM_API_KEY from the environment is used.
 */
const mart = (catalogId: string) => (apiKey?: string) =>
  createMartLLM(apiKey)(catalogId)

export const martllmModels: ModelConfig[] = [
  // Add MartLLM models manually here, e.g.:
  // {
  //   id: "martllm:anthropic/claude-sonnet-5",
  //   name: "Claude Sonnet 5 (MartLLM)",
  //   provider: "MartLLM",
  //   providerId: "martllm",
  //   modelFamily: "Claude",
  //   baseProviderId: "claude",
  //   description: "Claude Sonnet 5 via MartLLM.",
  //   tags: ["flagship", "coding", "reasoning"],
  //   contextWindow: 1000000,
  //   inputCost: 0.4,
  //   outputCost: 2.0,
  //   priceUnit: "per 1M tokens",
  //   vision: true, tools: true, audio: false, reasoning: true,
  //   webSearch: false, openSource: false,
  //   speed: "Medium", intelligence: "High",
  //   website: "https://martllm.com",
  //   apiDocs: "https://martllm.com/models",
  //   modelPage: "https://martllm.com/models",
  //   icon: "claude",
  //   apiSdk: mart("anthropic/claude-sonnet-5"),
  // },
]
