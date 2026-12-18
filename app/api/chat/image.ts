import { GET as galleryImage } from "@/app/api/orlon/gallery/[[...path]]/route"
import { startImageJob } from "@/lib/orlon/image-service"
import { ORLON_ANNOTATION } from "@/lib/orlon/chat-annotations"
import { safeUpstreamMessage } from "@/lib/orlon/error-text"
import { CHAT_IMAGE, extractChatImage } from "@/lib/create-image/chat"
import { createDataStreamResponse, formatDataStreamPart } from "ai"
import { createErrorResponse } from "./utils"

export async function chatImage(
  request: Request,
  prompt: string,
  job: string,
  image?: string,
  remixId?: string,
  referenceId?: string,
  /** The person's own subject, shown under the picture. */
  title?: string
) {
  if (!prompt.trim())
    return createErrorResponse({
      code: "image_prompt_required",
      message: "Describe the image you want to make.",
      statusCode: 400,
    })

  if (remixId && !image) {
    const source = await galleryImage(request, {
      params: Promise.resolve({ path: [remixId, "image"] }),
    })
    if (!source.ok)
      return createErrorResponse({
        message: "The reference image is unavailable.",
        statusCode: source.status,
      })
    const blob = await source.blob()
    if (blob.size > 2_900_000)
      return createErrorResponse({
        message: "The reference image is too large.",
        statusCode: 413,
      })
    image = `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString("base64")}`
  }

  const started = await startImageJob(request, {
    prompt, job, image, reference_id: image ? undefined : referenceId,
  })
  if (started instanceof Response) return started
  const headers = new Headers({ "Cache-Control": "no-store", "X-Accel-Buffering": "no" })
  if (started.setCookie) headers.append("Set-Cookie", started.setCookie)
  return createDataStreamResponse({
    headers,
    execute: async (writer) => {
      writer.writeMessageAnnotation({
        type: ORLON_ANNOTATION.activity,
        step: { id: "image", phase: "creation", state: "active" },
      })
      const response = await started.result
      if (request.signal.aborted) {
        writer.writeMessageAnnotation({
          type: ORLON_ANNOTATION.activity,
          step: { id: "image", phase: "creation", state: "cancelled" },
        })
        return
      }
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        writer.writeMessageAnnotation({
          type: ORLON_ANNOTATION.activity,
          step: { id: "image", phase: "creation", state: "failed" },
        })
        writer.write(formatDataStreamPart("error", JSON.stringify({
          error: safeUpstreamMessage(result?.error, {
            status: response.status,
            code: typeof result?.code === "string" ? result.code : undefined,
          }),
          status: response.status,
          code: typeof result?.code === "string" && /^[a-z0-9_]{1,60}$/.test(result.code)
            ? result.code : "image_generation_failed",
        })))
        return
      }
      const extracted = extractChatImage(result, title)
      writer.writeMessageAnnotation({
        type: ORLON_ANNOTATION.activity,
        step: {
          id: "image",
          phase: "creation",
          state: result?.stopped
            ? "cancelled"
            : extracted
              ? "completed"
              : "failed",
        },
      })
      if (result?.stopped) {
        writer.write(formatDataStreamPart("text", "Image generation stopped."))
      } else if (extracted) {
        writer.writeMessageAnnotation({
          type: CHAT_IMAGE,
          id: extracted.id,
          src: extracted.src,
          title: extracted.title,
        })
        writer.write(formatDataStreamPart("text", "Image generated."))
      } else {
        writer.write(
          formatDataStreamPart(
            "error",
            JSON.stringify({
              error: "The image service returned no picture.",
              code: "image_generation_failed",
              status: 502,
            })
          )
        )
      }
      writer.write(
        formatDataStreamPart("finish_message", { finishReason: "stop" })
      )
    },
  })
}
