import { createMartLLM } from "@/lib/martllm"
import type { ModelConfig } from "@/lib/models/types"
import { cleanModelDisplayName, companyLabelForId } from "@/lib/orlon/provider-label"
import {
  readMartLLMModelState,
  type MartLLMApprovedModel,
} from "./martllm-model-store"

const mart = (catalogId: string) => (apiKey?: string) =>
  createMartLLM(apiKey)(catalogId)

export function martllmApprovedToModelConfig(
  m: MartLLMApprovedModel
): ModelConfig {
  return {
    id: m.id,
    name: cleanModelDisplayName(m.name),
    provider: companyLabelForId(null, m.catalogId),
    providerId: "martllm",
    modelFamily: m.catalogId.split("/")[0],
    baseProviderId: "martllm",
    description: m.description,
    contextWindow: m.context,
    inputCost: m.inputUsd,
    outputCost: m.outputUsd,
    priceUnit: "per 1M tokens",
    vision: m.vision,
    reasoning: m.reasoning,
    tools: m.tools,
    audio: false,
    webSearch: false,
    openSource: false,
    website: "https://martllm.com",
    apiDocs: "https://martllm.com/docs",
    modelPage: "https://martllm.com/models",
    icon: m.catalogId.split("/")[0],
    orlonTier:
      m.tier === "free" || m.tier === "go" || m.tier === "plus" || m.tier === "pro"
        ? m.tier
        : undefined,
    unlimited: m.unlimited,
    free: m.tier === "free",
    apiSdk: mart(m.catalogId),
  }
}

/** Approved MartLLM models not hidden via the admin Removed list. */
export async function getApprovedMartLLMModels(): Promise<ModelConfig[]> {
  try {
    const state = await readMartLLMModelState()
    const removed = new Set(state.removed)
    return state.approved
      .filter((m) => !removed.has(m.id))
      .map(martllmApprovedToModelConfig)
  } catch {
    return []
  }
}
