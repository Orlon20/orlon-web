export const env = {
  OPENAI_API_KEY: process.env.OPENAI_API_KEY!,
  MISTRAL_API_KEY: process.env.MISTRAL_API_KEY!,
  GOOGLE_GENERATIVE_AI_API_KEY: process.env.GOOGLE_GENERATIVE_AI_API_KEY!,
  PERPLEXITY_API_KEY: process.env.PERPLEXITY_API_KEY!,
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY!,
  XAI_API_KEY: process.env.XAI_API_KEY!,
  GPU_ROUTER_API_KEY:
    process.env.GPU_ROUTER_API_KEY || process.env.GPUROUTER_API_KEY || "",
  MARTLLM_API_KEY: process.env.MARTLLM_API_KEY || "",
  TOKENROUTER_API_KEY:
    process.env.TOKENROUTER_API_KEY || process.env.TOKEN_ROUTER_API_KEY || "",
}

export function createEnvWithUserKeys(
  userKeys: Record<string, string> = {}
): typeof env {
  return {
    OPENAI_API_KEY: userKeys.openai || env.OPENAI_API_KEY,
    MISTRAL_API_KEY: userKeys.mistral || env.MISTRAL_API_KEY,
    PERPLEXITY_API_KEY: userKeys.perplexity || env.PERPLEXITY_API_KEY,
    GOOGLE_GENERATIVE_AI_API_KEY:
      userKeys.google || env.GOOGLE_GENERATIVE_AI_API_KEY,
    ANTHROPIC_API_KEY: userKeys.anthropic || env.ANTHROPIC_API_KEY,
    XAI_API_KEY: userKeys.xai || env.XAI_API_KEY,
    GPU_ROUTER_API_KEY: userKeys["gpu-router"] || env.GPU_ROUTER_API_KEY,
    MARTLLM_API_KEY: userKeys.martllm || env.MARTLLM_API_KEY,
    TOKENROUTER_API_KEY: userKeys.tokenrouter || env.TOKENROUTER_API_KEY,
  }
}
