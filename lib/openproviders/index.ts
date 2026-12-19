import { anthropic, createAnthropic } from "@ai-sdk/anthropic"
import { createGpuRouter } from "@/lib/gpurouter"
import { createMartLLM } from "@/lib/martllm"
import { createTokenRouter } from "@/lib/tokenrouter"
import { createGoogleGenerativeAI, google } from "@ai-sdk/google"
import { createMistral, mistral } from "@ai-sdk/mistral"
import { createOpenAI, openai } from "@ai-sdk/openai"
import { createPerplexity, perplexity } from "@ai-sdk/perplexity"
import type { LanguageModelV1 } from "@ai-sdk/provider"
import { createXai, xai } from "@ai-sdk/xai"
import { getProviderForModel } from "./provider-map"
import type {
  AnthropicModel,
  GeminiModel,
  GpuRouterModel,
  MartLLMModel,
  TokenRouterModel,
  MistralModel,
  OllamaModel,
  OpenAIModel,
  PerplexityModel,
  SupportedModel,
  XaiModel,
} from "./types"

type OpenAIChatSettings = Parameters<typeof openai>[1]
type MistralProviderSettings = Parameters<typeof mistral>[1]
type GoogleGenerativeAIProviderSettings = Parameters<typeof google>[1]
type PerplexityProviderSettings = Parameters<typeof perplexity>[0]
type AnthropicProviderSettings = Parameters<typeof anthropic>[1]
type XaiProviderSettings = Parameters<typeof xai>[1]
type OllamaProviderSettings = OpenAIChatSettings // Ollama uses OpenAI-compatible API
type GpuRouterProviderSettings = Parameters<
  ReturnType<typeof createGpuRouter>
>[1]
type MartLLMProviderSettings = Parameters<
  ReturnType<typeof createMartLLM>
>[1]
type TokenRouterProviderSettings = Parameters<
  ReturnType<typeof createTokenRouter>
>[1]

type ModelSettings<T extends SupportedModel> = T extends OpenAIModel
  ? OpenAIChatSettings
  : T extends MistralModel
    ? MistralProviderSettings
    : T extends PerplexityModel
      ? PerplexityProviderSettings
      : T extends GeminiModel
        ? GoogleGenerativeAIProviderSettings
        : T extends AnthropicModel
          ? AnthropicProviderSettings
          : T extends XaiModel
            ? XaiProviderSettings
            : T extends OllamaModel
              ? OllamaProviderSettings
              : T extends GpuRouterModel
                ? GpuRouterProviderSettings
                : T extends MartLLMModel
                  ? MartLLMProviderSettings
                  : T extends TokenRouterModel
                    ? TokenRouterProviderSettings
                    : never

export type OpenProvidersOptions<T extends SupportedModel> = ModelSettings<T>

// Get Ollama base URL from environment or use default
const getOllamaBaseURL = () => {
  if (typeof window !== "undefined") {
    // Client-side: use localhost
    return "http://localhost:11434/v1"
  }

  // Server-side: check environment variables
  return (
    process.env.OLLAMA_BASE_URL?.replace(/\/+$/, "") + "/v1" ||
    "http://localhost:11434/v1"
  )
}

// Create Ollama provider instance with configurable baseURL
const createOllamaProvider = () => {
  return createOpenAI({
    baseURL: getOllamaBaseURL(),
    apiKey: "ollama", // Ollama doesn't require a real API key
    name: "ollama",
  })
}

export function openproviders<T extends SupportedModel>(
  modelId: T,
  settings?: OpenProvidersOptions<T>,
  apiKey?: string
): LanguageModelV1 {
  const provider = getProviderForModel(modelId)

  if (provider === "openai") {
    if (apiKey) {
      const openaiProvider = createOpenAI({
        apiKey,
        compatibility: "strict",
      })
      return openaiProvider(
        modelId as OpenAIModel,
        settings as OpenAIChatSettings
      )
    }
    return openai(modelId as OpenAIModel, settings as OpenAIChatSettings)
  }

  if (provider === "mistral") {
    if (apiKey) {
      const mistralProvider = createMistral({ apiKey })
      return mistralProvider(
        modelId as MistralModel,
        settings as MistralProviderSettings
      )
    }
    return mistral(modelId as MistralModel, settings as MistralProviderSettings)
  }

  if (provider === "google") {
    if (apiKey) {
      const googleProvider = createGoogleGenerativeAI({ apiKey })
      return googleProvider(
        modelId as GeminiModel,
        settings as GoogleGenerativeAIProviderSettings
      )
    }
    return google(
      modelId as GeminiModel,
      settings as GoogleGenerativeAIProviderSettings
    )
  }

  if (provider === "perplexity") {
    if (apiKey) {
      const perplexityProvider = createPerplexity({ apiKey })
      return perplexityProvider(
        modelId as PerplexityModel
        // settings as PerplexityProviderSettings
      )
    }
    return perplexity(
      modelId as PerplexityModel
      // settings as PerplexityProviderSettings
    )
  }

  if (provider === "anthropic") {
    if (apiKey) {
      const anthropicProvider = createAnthropic({ apiKey })
      return anthropicProvider(
        modelId as AnthropicModel,
        settings as AnthropicProviderSettings
      )
    }
    return anthropic(
      modelId as AnthropicModel,
      settings as AnthropicProviderSettings
    )
  }

  if (provider === "xai") {
    if (apiKey) {
      const xaiProvider = createXai({ apiKey })
      return xaiProvider(modelId as XaiModel, settings as XaiProviderSettings)
    }
    return xai(modelId as XaiModel, settings as XaiProviderSettings)
  }

  if (provider === "ollama") {
    const ollamaProvider = createOllamaProvider()
    return ollamaProvider(
      modelId as OllamaModel,
      settings as OllamaProviderSettings
    )
  }

  if (provider === "gpu-router") {
    const catalogId = (modelId as string).replace(/^gpurouter:/, "")
    const gpuRouterProvider = createGpuRouter(apiKey)
    return gpuRouterProvider(
      catalogId,
      settings as GpuRouterProviderSettings
    )
  }

  if (provider === "martllm") {
    const catalogId = (modelId as string).replace(/^martllm:/, "")
    const martllmProvider = createMartLLM(apiKey)
    return martllmProvider(
      catalogId,
      settings as MartLLMProviderSettings
    )
  }

  if (provider === "tokenrouter") {
    const catalogId = (modelId as string).replace(/^tokenrouter:/, "")
    const tokenrouterProvider = createTokenRouter(apiKey)
    return tokenrouterProvider(
      catalogId,
      settings as TokenRouterProviderSettings
    )
  }

  throw new Error(`Unsupported model: ${modelId}`)
}
