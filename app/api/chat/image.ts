import { GET as galleryImage } from "@/app/api/orlon/gallery/[[...path]]/route"
import { POST as makeImage } from "@/app/api/orlon/images/[[...path]]/route"
import { CHAT_IMAGE, IMAGE_DATA_URL, IMAGE_ID } from "@/lib/create-image/chat"
import { createDataStreamResponse, formatDataStreamPart } from "ai"
import { createErrorResponse } from "./utils"

export async function chatImage(
  request: Request,
  prompt: string,
  job: string,
  image?: string,
  remixId?: string,
  referenceId?: string
) {
  if (!prompt.trim())
    return createErrorResponse({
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

  const response = await makeImage(
    new Request(request.url, {
      method: "POST",
      headers: request.headers,
      signal: request.signal,
      body: JSON.stringify({
        prompt,
        job,
        image,
        reference_id: image ? undefined : referenceId,
      }),
    }),
    { params: Promise.resolve({}) }
  )
  if (!response.ok) return response
  const result = await response.json().catch(() => null)
  const id =
    typeof result?.id === "string" && IMAGE_ID.test(result.id)
      ? result.id
      : null
  const src =
    typeof result?.src === "string" &&
    result.src.length <= 4_000_000 &&
    IMAGE_DATA_URL.test(result.src)
      ? result.src
      : null
  const headers = new Headers({ "Cache-Control": "no-store" })
  for (const cookie of response.headers.getSetCookie())
    headers.append("Set-Cookie", cookie)
  return createDataStreamResponse({
    headers,
    execute(writer) {
      if (result?.stopped) {
        writer.write(formatDataStreamPart("text", "Image generation stopped."))
      } else if (id || src) {
        writer.writeMessageAnnotation({
          type: CHAT_IMAGE,
          id,
          src,
          title:
            typeof result.title === "string"
              ? result.title.slice(0, 160)
              : "Generated image",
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
