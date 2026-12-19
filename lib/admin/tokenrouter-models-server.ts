import {
  gatewayApprovedToModelConfig,
  getApprovedForGateway,
  TOKENROUTER_GATEWAY_META,
} from "./gateway-models-server.ts"
import type { TokenRouterApprovedModel } from "./tokenrouter-model-store.ts"

export function tokenRouterApprovedToModelConfig(
  m: TokenRouterApprovedModel
) {
  return gatewayApprovedToModelConfig(m, TOKENROUTER_GATEWAY_META)
}

/** Approved TokenRouter models not hidden via the admin Removed list. */
export async function getApprovedTokenRouterModels() {
  return getApprovedForGateway(TOKENROUTER_GATEWAY_META)
}
