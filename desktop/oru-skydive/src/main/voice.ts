import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { speechChunks, speechText } from "../shared/speech"
import {
  ORLON_API_ORIGIN,
  ORLON_WEB_ORIGIN,
  type SpeakResult,
  type TranscribeResult,
} from "../shared/types"

const execFileAsync = promisify(execFile)

export async function synthesizeOruVoice(opts: {
  text: string
  token: string
  deviceId: string
  signal?: AbortSignal
}): Promise<SpeakResult> {
  const clean = speechText(opts.text)
  const chunk = speechChunks(clean, 1000)[0]
  if (!chunk) return { ok: false, error: "Nothing to speak." }

  if (opts.token) {
    try {
      const res = await fetch(`${ORLON_API_ORIGIN}/v1/speak`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${opts.token}`,
          "Content-Type": "application/json",
          "X-Orlon-Client": "oru-skydive",
          "X-Orlon-Device": opts.deviceId,
        },
        body: JSON.stringify({ text: chunk }),
        signal: opts.signal
          ? AbortSignal.any([opts.signal, AbortSignal.timeout(20_000)])
          : AbortSignal.timeout(20_000),
      })

      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer())
        if (buf.length > 0) {
          return {
            ok: true,
            audioBase64: buf.toString("base64"),
            mimeType: res.headers.get("content-type") || "audio/wav",
          }
        }
      }
    } catch {
      // Fall through to local/browser voice fallback
    }
  }

  if (process.platform === "linux") {
    try {
      const { stdout } = await execFileAsync(
        "espeak-ng",
        ["--stdout", "-s", "168", "-p", "54", chunk],
        { encoding: "buffer", maxBuffer: 8 * 1024 * 1024, timeout: 10_000 }
      )
      if (stdout && stdout.length > 44) {
        return {
          ok: true,
          audioBase64: stdout.toString("base64"),
          mimeType: "audio/wav",
          usedLocal: true,
        }
      }
    } catch {
      // Renderer falls back to Web Speech synthesis
    }
  }

  return { ok: true, usedLocal: true }
}

export async function transcribeWithOrlon(opts: {
  wavBase64: string
  token: string
  deviceId: string
}): Promise<TranscribeResult> {
  if (!opts.token) {
    return {
      ok: false,
      error: "Sign in to Orlon to use voice input.",
    }
  }

  const audio = Buffer.from(opts.wavBase64, "base64")
  if (audio.length < 44) {
    return { ok: false, error: "Recording was too short." }
  }

  try {
    const res = await fetch(`${ORLON_WEB_ORIGIN}/api/orlon/voice/transcribe`, {
      method: "POST",
      headers: {
        "Content-Type": "audio/wav",
        Accept: "application/json",
        Origin: ORLON_WEB_ORIGIN,
        Cookie: `orlon_device=${opts.deviceId}; orlon_session=${opts.token}`,
        "X-Orlon-Client": "oru-skydive",
        "User-Agent": "Oru-Skydive",
      },
      body: audio,
      signal: AbortSignal.timeout(30_000),
    })

    const data = (await res.json().catch(() => ({}))) as {
      text?: string
      transcript?: string
      error?: string
    }

    if (!res.ok) {
      return {
        ok: false,
        error: data.error || "Voice transcription couldn't finish.",
      }
    }

    const transcript = (data.text ?? data.transcript ?? "").trim()
    if (!transcript) {
      return { ok: false, error: "Didn't catch that. Try again." }
    }
    return { ok: true, text: transcript }
  } catch {
    return { ok: false, error: "Voice input is temporarily unavailable." }
  }
}
