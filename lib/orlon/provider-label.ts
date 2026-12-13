export const COMPANY_LABELS: Record<string, string> = {
  anthropic: "Anthropic",
  baidu: "Baidu",
  cloudflare: "Cloudflare",
  cohere: "Cohere",
  deepseek: "DeepSeek",
  "deepseek-ai": "DeepSeek",
  google: "Google",
  "ibm-granite": "IBM Granite",
  inclusionai: "InclusionAI",
  liquid: "Liquid AI",
  meta: "Meta",
  "meta-llama": "Meta",
  minimax: "MiniMax",
  minimaxai: "MiniMax",
  mistral: "Mistral",
  mistralai: "Mistral",
  moonshotai: "Moonshot AI",
  nousresearch: "Nous Research",
  nvidia: "NVIDIA",
  openai: "OpenAI",
  orlon: "Orlon",
  qwen: "Qwen",
  stepfun: "StepFun",
  "stepfun-ai": "StepFun",
  tencent: "Tencent",
  thinkingmachines: "Thinking Machines",
  "x-ai": "xAI",
  xai: "xAI",
  xiaomi: "Xiaomi",
  "z-ai": "Z.ai",
  "zai-org": "Z.ai",
}

const ROUTER_PROVIDERS = new Set(["gpu-router", "gpu router", "martllm"])

export function stripGatewayPrefix(id: string): string {
  return id.replace(/^(?:gpurouter|martllm):/i, "")
}

export function cleanModelDisplayName(name: string): string {
  return name.replace(/\s*\((?:GPU Router|MartLLM)\)\s*$/i, "").trim()
}

export function companyLabelForId(logo: string | null, id: string): string {
  if (logo) {
    const cleanLogo = logo.trim().toLowerCase()
    if (!ROUTER_PROVIDERS.has(cleanLogo)) {
      if (COMPANY_LABELS[cleanLogo]) return COMPANY_LABELS[cleanLogo]
    }
  }

  const canonical = stripGatewayPrefix(id)
  const prefix = canonical.split("/")[0]?.toLowerCase()
  if (prefix && !ROUTER_PROVIDERS.has(prefix)) {
    if (COMPANY_LABELS[prefix]) return COMPANY_LABELS[prefix]
    return prefix
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  }

  return "Orlon"
}

export function companyLabelForModel(model: {
  id: string
  provider?: string
  modelFamily?: string
}): string {
  const provider = model.provider?.trim()
  if (provider && !ROUTER_PROVIDERS.has(provider.toLowerCase())) {
    return provider
  }
  if (model.modelFamily) {
    return companyLabelForId(model.modelFamily, model.id)
  }
  return companyLabelForId(null, model.id)
}
