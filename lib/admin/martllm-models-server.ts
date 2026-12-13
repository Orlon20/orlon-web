import {
  gatewayApprovedToModelConfig,
  getApprovedForGateway,
  MARTLLM_GATEWAY_META,
} from "./gateway-models-server.ts"
import type { MartLLMApprovedModel } from "./martllm-model-store.ts"

export function martllmApprovedToModelConfig(m: MartLLMApprovedModel) {
  return gatewayApprovedToModelConfig(m, MARTLLM_GATEWAY_META)
}

/** Approved MartLLM models not hidden via the admin Removed list. */
export async function getApprovedMartLLMModels() {
  return getApprovedForGateway(MARTLLM_GATEWAY_META)
}
