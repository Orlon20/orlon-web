import {
  gatewayApprovedToModelConfig,
  getApprovedForGateway,
  GPUROUTER_GATEWAY_META,
} from "./gateway-models-server.ts"
import type { GpuRouterApprovedModel } from "./gpurouter-model-store.ts"

export function gpuRouterApprovedToModelConfig(m: GpuRouterApprovedModel) {
  return gatewayApprovedToModelConfig(m, GPUROUTER_GATEWAY_META)
}

/** Approved GPU Router models not hidden via the admin Removed list. */
export async function getApprovedGpuRouterModels() {
  return getApprovedForGateway(GPUROUTER_GATEWAY_META)
}
