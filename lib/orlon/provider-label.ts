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

const ROUTER_PROVIDERS = new Set([
  "gpu-router",
  "gpu router",
  "gpurouter",
  "martllm",
  "tokenrouter",
  "token router",
  "openrouter",
  "refuseless",
  "cloudflare",
])

export function stripGatewayPrefix(id: string): string {
  // Only an explicit `provider:` prefix names a gateway. A bare model family such as
  // `mistral-small-4` or `gemini-4-neon` is the model's own name, not a prefix to strip.
  return id.replace(/^(?:gpurouter|martllm|tokenrouter|groq|cerebras|gemini|mistral|sambanova|nim|huggingface|github|refuseless|cloudflare):/i, "")
}

export function cleanModelDisplayName(name: string): string {
  return name
    .replace(/\s*\((?:GPU Router|MartLLM|TokenRouter|OpenRouter|Refuseless|Groq)\)\s*/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
}

export function sanitizePublicDescription(description: string | undefined | null): string | undefined {
  if (typeof description !== "string") return undefined
  const cleaned = description
    .replace(/,?\s*served\s+by\s+[A-Za-z0-9 .-]+/gi, "")
    .replace(/\s*\((?:GPU Router|MartLLM|TokenRouter|OpenRouter|Refuseless|Groq)\)\s*/gi, " ")
    .replace(/\s*\bvia\s+(?:GPU Router|MartLLM|TokenRouter|OpenRouter|Refuseless)\b[^.,;—-]*/gi, " ")
    .replace(/\b(?:OpenRouter|Refuseless|GPU Router|MartLLM|TokenRouter)\b/gi, "Orlon")
    .replace(/\s+([.,;—])/g, " $1")
    .replace(/\s{2,}/g, " ")
    .replace(/\s*—\s*$/g, "")
    .trim()
  return cleaned || undefined
}

const SLUG_ALIASES: Record<string, string> = {
  "zai-org": "z-ai",
  "deepseek-ai": "deepseek",
  minimaxai: "minimax",
  "meta-llama": "meta",
  "stepfun-ai": "stepfun",
}

export function companySlugForId(logo: string | null | undefined, id: string): string {
  if (logo) {
    const cleanLogo = logo.trim().toLowerCase()
    if (cleanLogo && !ROUTER_PROVIDERS.has(cleanLogo)) {
      return SLUG_ALIASES[cleanLogo] ?? cleanLogo
    }
  }
  const canonical = stripGatewayPrefix(id).replace(/^@cf\//, "")
  const prefix = canonical.split("/")[0]?.toLowerCase()
  if (prefix && !ROUTER_PROVIDERS.has(prefix)) {
    return SLUG_ALIASES[prefix] ?? prefix
  }
  return "orlon"
}

/** Canonical model identity so proxy + gateway routes collapse duplicates (e.g. openai/gpt-6.2-sol vs martllm:openai/gpt-6.2-sol). */
export function canonicalModelKey(id: string): string {
  return id
    .replace(/^(?:gpurouter|martllm|tokenrouter|refuseless|cloudflare):?/i, "")
    .replace(/^@cf\//i, "")
    .replace(/:free$/i, "")
    .toLowerCase()
    .trim()
}

export function normalizedModelNameKey(name: string, company: string): string {
  const cleanName = cleanModelDisplayName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
  return cleanName ? `${company.toLowerCase()}::${cleanName}` : ""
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
