import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { speechChunks, speechText } from "../shared/speech"
import type { AppSettings, SpeakResult, TranscribeResult } from "../shared/types"

const execFileAsync = promisify(execFile)

/**
 * Synthesizes Oru's spoken response via Orlon's `/v1/speak` endpoint (Bearer auth),
 * returning base64 audio so the Electron renderer can play it smoothly with
 * interruption support. Falls back gracefully to local `espeak-ng` or browser TTS.
 */
export async function synthesizeOruVoice(opts: {
  text: string
  settings: AppSettings
  token: string
  deviceId: string
  signal?: AbortSignal
}): Promise<SpeakResult> {
  const clean = speechText(opts.text)
  const chunk = speechChunks(clean, 1000)[0]
  if (!chunk) return { ok: false, error: "Nothing to speak." }

  if (opts.token) {
    const apiOrigin = opts.settings.orlonApiOrigin.replace(/\/$/, "")
    try {
      const res = await fetch(`${apiOrigin}/v1/speak`, {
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

  // On Linux, generate quick WAV via espeak-ng if installed so voice still works offline.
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
      // Renderer will fall back to Web Speech synthesis
    }
  }

  return { ok: true, usedLocal: true }
}

/**
 * Transcribes a recorded 16kHz mono PCM WAV via Orlon's `/api/orlon/voice/transcribe`
 * endpoint using the signed-in Orlon session.
 */
export async function transcribeWithOrlon(opts: {
  wavBase64: string
  settings: AppSettings
  token: string
  deviceId: string
}): Promise<TranscribeResult> {
  if (!opts.token) {
    return {
      ok: false,
      error: "Sign in to Orlon to use Orlon voice transcription (or use browser speech).",
    }
  }

  const audio = Buffer.from(opts.wavBase64, "base64")
  if (audio.length < 44) {
    return { ok: false, error: "Recording was too short." }
  }

  const origin = opts.settings.orlonOrigin.replace(/\/$/, "")
  try {
    const res = await fetch(`${origin}/api/orlon/voice/transcribe`, {
      method: "POST",
      headers: {
        "Content-Type": "audio/wav",
        Accept: "application/json",
        Origin: origin,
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
        error: data.error || `Orlon transcription failed (${res.status}).`,
      }
    }

    const transcript = (data.text ?? data.transcript ?? "").trim()
    if (!transcript) {
      return { ok: false, error: "No speech detected in recording." }
    }
    return { ok: true, text: transcript }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Voice transcription unavailable: ${err.message}`
          : "Voice transcription unavailable.",
    }
  }
}
