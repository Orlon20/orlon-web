import { readImageModelConfig } from "@/lib/admin/image-model-store"
import { generateFallbackImage } from "@/lib/orlon/image-fallback"
import { generateMartLLMImage } from "@/lib/orlon/image-martllm"
import {
  enforceImageOverridePolicy,
  recordLocalOverrideImage,
} from "@/lib/orlon/image-service"
import { safeUpstreamMessage } from "@/lib/orlon/error-text"
import { webFetch } from "@/lib/orlon/legacy-web"
import { getSession, isValidToken, SESSION_COOKIE } from "@/lib/orlon/session"
import { NextResponse } from "next/server"
import { randomBytes, randomUUID } from "node:crypto"

export const dynamic = "force-dynamic"

const DEVICE_RE = /^[a-f0-9]{32}$/

function openAIError(message: string, status: number, code = "image_generation_failed") {
  return NextResponse.json(
    {
      error: {
        message,
        type: "orlon_error",
        code,
      },
    },
    { status, headers: { "Cache-Control": "no-store" } }
  )
}

function bearerToken(request: Request) {
  const auth = request.headers.get("authorization") ?? ""
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim())
  return match?.[1]?.trim() || null
}

function deviceFor(request: Request) {
  const raw = request.headers.get("x-quark-device")?.trim().toLowerCase() ?? ""
  return DEVICE_RE.test(raw) ? raw : randomBytes(16).toString("hex")
}

async function readImageInput(request: Request): Promise<{ prompt: string; image?: string }> {
  const contentType = request.headers.get("content-type") ?? ""
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData()
    const prompt = String(form.get("prompt") ?? "").trim()
    const file = form.get("image") ?? form.get("image[]")
    if (file instanceof File && file.size > 0) {
      const mime = file.type || "image/png"
      const b64 = Buffer.from(await file.arrayBuffer()).toString("base64")
      return { prompt, image: `data:${mime};base64,${b64}` }
    }
    return { prompt }
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : ""
  const image = typeof body?.image === "string" ? body.image : undefined
  return { prompt, image }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path?: string[] }> }
) {
  const { path = [] } = await context.params
  const route = path.join("/")
  if (route !== "images/generations" && route !== "images/edits") {
    return openAIError("Unsupported Orlon image endpoint.", 404, "not_found")
  }

  const token = bearerToken(request)
  if (!isValidToken(token)) {
    return openAIError("Sign in to Orlon to generate images.", 401, "unauthorized")
  }
  const session = await getSession(
    new Request(request.url, {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    })
  )
  if (session.state !== "signedIn") {
    return openAIError("Sign in to Orlon to generate images.", 401, "unauthorized")
  }

  const { prompt, image } = await readImageInput(request)
  if (!prompt) {
    return openAIError("Describe the image you want to create.", 400, "invalid_request")
  }

  const device = deviceFor(request)

  // Respect admin-configured underlying image model (MartLLM or Workers AI).
  const configured = await readImageModelConfig().catch(() => null)
  if (configured && configured.provider !== "default" && !request.signal.aborted) {
    const policy = await enforceImageOverridePolicy(request, {
      token,
      device,
      username: session.user.username,
    })
    if (!policy.ok) {
      return openAIError(policy.error, policy.status, policy.code)
    }
    const targetModel =
      configured.provider === "martllm"
        ? image
          ? configured.editModel
          : configured.generateModel
        : undefined
    if (configured.provider === "martllm" && targetModel) {
      const martImage = await generateMartLLMImage({
        model: targetModel,
        prompt,
        image: image ?? null,
        signal: request.signal,
      }).catch(() => null)
      if (martImage && typeof martImage.src === "string") {
        recordLocalOverrideImage(session.user.username)
        const b64 = martImage.src.replace(/^data:[^;]+;base64,/, "")
        return NextResponse.json(
          { created: Math.floor(Date.now() / 1000), data: [{ b64_json: b64 }] },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        )
      }
      if (!configured.fallbackToDefault) {
        return openAIError(
          "The configured image model couldn't finish that request. Try again.",
          503,
          "image_generation_failed"
        )
      }
    } else if (configured.provider === "workers-ai") {
      const cfImage = await generateFallbackImage({
        prompt: image ? `Edit the reference image: ${prompt}` : prompt,
        image: image ?? null,
      }).catch(() => null)
      if (cfImage && typeof cfImage.src === "string") {
        recordLocalOverrideImage(session.user.username)
        const b64 = cfImage.src.replace(/^data:[^;]+;base64,/, "")
        return NextResponse.json(
          { created: Math.floor(Date.now() / 1000), data: [{ b64_json: b64 }] },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        )
      }
    }
  }

  const cookie = `orlon_device=${device}; ${SESSION_COOKIE}=${token}`
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    Cookie: cookie,
    "X-Orlon-Client": "desktop",
    "User-Agent": "Orlon-Code",
  }

  try {
    const convRes = await webFetch("/api/conversations", {
      method: "POST",
      headers,
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]),
    })
    const convData = (await convRes.json().catch(() => null)) as { id?: unknown; error?: unknown; code?: unknown } | null
    if (!convRes.ok || typeof convData?.id !== "string") {
      const msg = typeof convData?.error === "string" ? convData.error : "Could not start Orlon image session."
      const code = typeof convData?.code === "string" ? convData.code : "image_session_failed"
      return openAIError(msg, convRes.status, code)
    }

    const imgRes = await webFetch("/api/images", {
      method: "POST",
      headers,
      body: JSON.stringify({
        conversation_id: convData.id,
        job: randomUUID(),
        prompt,
        ...(image ? { image } : {}),
      }),
      cache: "no-store",
      signal: request.signal,
    })

    const rawText = await imgRes.text()
    let parsed: Record<string, unknown> | null = null
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>
    } catch {
      parsed = null
    }

    if (!imgRes.ok) {
      if (
        !request.signal.aborted &&
        (imgRes.status >= 500 || /image_capacity|temporarily at capacity|capacity/i.test(rawText))
      ) {
        const fallback = await generateFallbackImage({
          prompt: image ? `Edit the reference image: ${prompt}` : prompt,
          image: image ?? null,
        }).catch(() => null)
        if (fallback && typeof fallback.src === "string") {
          const b64 = fallback.src.replace(/^data:[^;]+;base64,/, "")
          return NextResponse.json(
            { created: Math.floor(Date.now() / 1000), data: [{ b64_json: b64 }] },
            { status: 200, headers: { "Cache-Control": "no-store" } }
          )
        }
      }
      const rawMsg = typeof parsed?.error === "string" ? parsed.error : ""
      const code = typeof parsed?.code === "string" ? parsed.code : "image_generation_failed"
      const msg = safeUpstreamMessage(rawMsg, { status: imgRes.status, code })
      return openAIError(msg, imgRes.status, code)
    }

    const src = typeof parsed?.src === "string" ? parsed.src : null
    if (src && src.startsWith("data:")) {
      const b64 = src.replace(/^data:[^;]+;base64,/, "")
      return NextResponse.json(
        { created: Math.floor(Date.now() / 1000), data: [{ b64_json: b64 }] },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      )
    }

    const id = typeof parsed?.id === "string" ? parsed.id : null
    if (id) {
      const fileRes = await webFetch(`/api/images/${encodeURIComponent(id)}/image`, {
        method: "GET",
        headers: { Cookie: cookie, "X-Orlon-Client": "desktop", "User-Agent": "Orlon-Code" },
        cache: "no-store",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]),
      })
      if (fileRes.ok) {
        const b64 = Buffer.from(await fileRes.arrayBuffer()).toString("base64")
        return NextResponse.json(
          { created: Math.floor(Date.now() / 1000), data: [{ b64_json: b64 }] },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        )
      }
    }

    return openAIError("Orlon returned an empty image response.", 502, "empty_image_response")
  } catch {
    if (request.signal.aborted) {
      return openAIError("Image request cancelled.", 499, "cancelled")
    }
    return openAIError("The image service is unavailable.", 503, "unavailable")
  }
}
