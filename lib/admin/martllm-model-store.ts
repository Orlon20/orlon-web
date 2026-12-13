import {
  createGatewayModelStore,
  type GatewayApprovedModel,
  type GatewayModelState,
} from "./gateway-model-store.ts"

/** Manual curation state for MartLLM models discovered from the live catalog. */

export type MartLLMApprovedModel = GatewayApprovedModel
export type MartLLMModelState = GatewayModelState

const store = createGatewayModelStore({
  prefix: "martllm:",
  storageKey: "martllm_models",
  localFilename: "martllm-models.json",
  label: "MartLLM",
})

export const readMartLLMModelState = store.readState
export const approveMartLLMModel = store.approveModel
export const dismissMartLLMModel = store.dismissModel
export const editMartLLMModel = store.editModel
export const removeMartLLMModel = store.removeModel
export const setMartLLMRemovedList = store.setRemovedList
