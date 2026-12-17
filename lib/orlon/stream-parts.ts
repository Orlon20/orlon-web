/**
 * Data-stream part surgery for the chat response.
 *
 * The AI SDK closes the data stream before `onFinish` runs, so an annotation
 * written from that callback never reaches the browser. Truncation has to be
 * reported from inside the stream, immediately before the finish part, which
 * is what this transform does.
 *
 * The wire format is one part per line, `TYPE:JSON`, and `JSON.stringify`
 * never emits a raw newline, so splitting on `\n` is safe. Every part that is
 * not a length-limited finish passes through byte-for-byte.
 */

/** The annotation written when the model stops at its output limit. */
export const TRUNCATION_ANNOTATION = {
  type: "orlon-truncated",
  truncated: true,
} as const

function isLengthLimitedFinish(line: string): boolean {
  if (!line.startsWith("d:")) return false
  try {
    const value = JSON.parse(line.slice(2)) as { finishReason?: unknown }
    return value?.finishReason === "length"
  } catch {
    return false
  }
}

export function annotateTruncation(
  source: ReadableStream<Uint8Array>
): ReadableStream<string> {
  const decoder = new TextDecoder()
  let buffer = ""
  let sent = false

  const emit = (
    line: string,
    controller: TransformStreamDefaultController<string>
  ) => {
    if (!line) return
    if (!sent && isLengthLimitedFinish(line)) {
      sent = true
      controller.enqueue(`8:${JSON.stringify([TRUNCATION_ANNOTATION])}\n`)
    }
    controller.enqueue(`${line}\n`)
  }

  return source.pipeThrough(
    new TransformStream<Uint8Array, string>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true })
        let index = buffer.indexOf("\n")
        while (index >= 0) {
          emit(buffer.slice(0, index), controller)
          buffer = buffer.slice(index + 1)
          index = buffer.indexOf("\n")
        }
      },
      flush(controller) {
        buffer += decoder.decode()
        emit(buffer, controller)
      },
    })
  )
}
