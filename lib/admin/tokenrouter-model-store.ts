import {
  createGatewayModelStore,
  type GatewayApprovedModel,
  type GatewayModelState,
} from "./gateway-model-store.ts"

/** Manual curation state for TokenRouter models discovered from the live catalog. */

export type TokenRouterApprovedModel = GatewayApprovedModel
export type TokenRouterModelState = GatewayModelState

const store = createGatewayModelStore({
  prefix: "tokenrouter:",
  storageKey: "tokenrouter_models",
  localFilename: "tokenrouter-models.json",
  label: "TokenRouter",
})

export const readTokenRouterModelState = store.readState
export const approveTokenRouterModel = store.approveModel
export const dismissTokenRouterModel = store.dismissModel
export const editTokenRouterModel = store.editModel
export const removeTokenRouterModel = store.removeModel
export const setTokenRouterRemovedList = store.setRemovedList
