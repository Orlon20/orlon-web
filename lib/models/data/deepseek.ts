import { createGpuRouter } from "@/lib/gpurouter"
import type { ModelConfig } from "../types"

// Direct DeepSeek models, served through GPU Router.
// Ids stay un-namespaced (`deepseek-r1`, `deepseek-v3`) for backward
// compatibility; the SDK routes through GPU Router with the platform/BYOK key.
const gpu = (catalogId: string) => (apiKey?: string) =>
  createGpuRouter(apiKey)(catalogId)

const deepseekModels: ModelConfig[] = [
  {
    id: "deepseek-r1",
    name: "DeepSeek R1",
    provider: "DeepSeek",
    providerId: "deepseek",
    modelFamily: "DeepSeek",
    baseProviderId: "deepseek",
    description:
      "Flagship model by DeepSeek, optimized for performance and reliability.",
    tags: ["flagship", "reasoning", "performance", "reliability"],
    contextWindow: 128000,
    inputCost: 0.14,
    outputCost: 0.28,
    priceUnit: "per 1M tokens",
    vision: false,
    tools: true,
    audio: false,
    reasoning: true,
    openSource: false,
    speed: "Medium",
    intelligence: "High",
    website: "https://deepseek.com",
    apiDocs: "https://gpurouter.io/models",
    modelPage: "https://deepseek.com",
    releasedAt: "2024-04-01",
    icon: "deepseek",
    apiSdk: gpu("deepseek/deepseek-r1-0528"),
  },
  {
    id: "deepseek-v3",
    name: "DeepSeek-V3",
    provider: "DeepSeek",
    providerId: "deepseek",
    modelFamily: "DeepSeek",
    baseProviderId: "deepseek",
    description: "Smaller open-weight DeepSeek model for casual or hobby use.",
    tags: ["open-source", "smaller", "hobby", "research"],
    contextWindow: 128000,
    inputCost: 0.0,
    outputCost: 0.0,
    priceUnit: "per 1M tokens",
    vision: false,
    tools: true,
    audio: false,
    reasoning: true,
    openSource: true,
    speed: "Fast",
    intelligence: "Medium",
    website: "https://deepseek.com",
    apiDocs: "https://gpurouter.io/models",
    modelPage: "https://github.com/deepseek-ai",
    releasedAt: "2024-12-26",
    icon: "deepseek",
    apiSdk: gpu("deepseek-v3"),
  },
]

export { deepseekModels }
