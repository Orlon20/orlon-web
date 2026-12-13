import {
  createGatewayModelStore,
  type GatewayApprovedModel,
  type GatewayModelState,
} from "./gateway-model-store.ts"

/** Manual curation state for GPU Router models discovered from the live catalog. */

export type GpuRouterApprovedModel = GatewayApprovedModel
export type GpuRouterModelState = GatewayModelState

const store = createGatewayModelStore({
  prefix: "gpurouter:",
  storageKey: "gpurouter_models",
  localFilename: "gpurouter-models.json",
  label: "GPU Router",
})

export const readGpuRouterModelState = store.readState
export const approveGpuRouterModel = store.approveModel
export const dismissGpuRouterModel = store.dismissModel
export const editGpuRouterModel = store.editModel
export const removeGpuRouterModel = store.removeModel
export const setGpuRouterRemovedList = store.setRemovedList
