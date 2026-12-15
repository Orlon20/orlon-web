import { canUseAdminApi } from "@/lib/admin/access"
import { authJson, gateFailure } from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"
import {
  readImageModelConfig,
  saveImageModelConfig,
  type ImageModelProvider,
} from "@/lib/admin/image-model-store"
import { sameOrigin } from "@/lib/admin/request"
import { isRecentAdminAuth } from "@/lib/admin/session-store"
import { appendAudit } from "@/lib/admin/store"
import { fetchMartLLMImageCatalog } from "@/lib/martllm"
import { resolveMartLLMApiKey } from "@/lib/martllm-server"
import { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const VALID_PROVIDERS = new Set<ImageModelProvider>([
  "default",
  "martllm",
  "workers-ai",
])

export async function GET(request: NextRequest) {
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }
  if (!canUseAdminApi(gate, "GET", "/config")) {
    return authJson({ error: "Access denied." }, 403)
  }

  const refresh = request.nextUrl.searchParams.get("refresh") === "1"
  const [config, apiKey] = await Promise.all([
    readImageModelConfig({ fresh: true }),
    resolveMartLLMApiKey().catch(() => undefined),
  ])

  let models: Awaited<ReturnType<typeof fetchMartLLMImageCatalog>> = []
  let catalogError: string | null = null
  try {
    models = await fetchMartLLMImageCatalog(apiKey, { force: refresh })
  } catch (err) {
    catalogError =
      err instanceof Error ? err.message : "Could not load MartLLM image models."
  }

  return authJson(
    {
      config,
      martllmKeyConfigured: Boolean(apiKey),
      models,
      ...(catalogError ? { catalogError } : {}),
    },
    200
  )
}

export async function POST(request: NextRequest) {
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }
  if (!sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }
  if (!canUseAdminApi(gate, "POST", "/config")) {
    return authJson({ error: "Access denied." }, 403)
  }
  if (!isRecentAdminAuth(gate.session)) {
    return authJson(
      {
        error: "Confirm your authenticator code to continue.",
        code: "reauth_required",
      },
      403
    )
  }

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null
  if (!body || typeof body !== "object") {
    return authJson({ error: "Invalid request body." }, 400)
  }

  const provider =
    typeof body.provider === "string" &&
    VALID_PROVIDERS.has(body.provider as ImageModelProvider)
      ? (body.provider as ImageModelProvider)
      : null
  if (!provider) {
    return authJson(
      { error: "Choose Orlon default, MartLLM, or Workers AI." },
      400
    )
  }

  const MODEL_ID_RE = /^[a-z0-9._:/-]+$/i
  const generateModel =
    typeof body.generateModel === "string" ? body.generateModel.trim().slice(0, 180) : ""
  const editModel =
    typeof body.editModel === "string" ? body.editModel.trim().slice(0, 180) : ""
  if (provider === "martllm" && !generateModel) {
    return authJson(
      { error: "Pick a MartLLM image generation model first." },
      400
    )
  }
  if (generateModel && !MODEL_ID_RE.test(generateModel)) {
    return authJson({ error: "Invalid image generation model ID." }, 400)
  }
  if (editModel && !MODEL_ID_RE.test(editModel)) {
    return authJson({ error: "Invalid image edit model ID." }, 400)
  }

  let saved: Awaited<ReturnType<typeof saveImageModelConfig>>
  try {
    saved = await saveImageModelConfig({
      provider,
      generateModel: generateModel || undefined,
      generateModelName:
        typeof body.generateModelName === "string"
          ? body.generateModelName.trim() || undefined
          : undefined,
      editModel: editModel || undefined,
      editModelName:
        typeof body.editModelName === "string"
          ? body.editModelName.trim() || undefined
          : undefined,
      fallbackToDefault: body.fallbackToDefault !== false,
    })
  } catch (error) {
    return authJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not save the image model configuration.",
      },
      500
    )
  }

  await appendAudit({
    actorId: String(gate.user.created),
    actorUsername: gate.user.username,
    action: "image.model.updated",
    target: "/image-model",
    detail: {
      provider: saved.provider,
      ...(saved.generateModel ? { generateModel: saved.generateModel } : {}),
      ...(saved.editModel ? { editModel: saved.editModel } : {}),
    },
  }).catch(() => undefined)

  return authJson({ ok: true, config: saved }, 200)
}
