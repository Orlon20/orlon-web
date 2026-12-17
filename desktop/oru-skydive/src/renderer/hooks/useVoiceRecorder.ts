import { useCallback, useRef, useState } from "react"

/**
 * Encodes Float32 PCM samples into a 16-bit mono RIFF/WAVE Buffer (16kHz),
 * matching the exact WAV format expected by Orlon's `/api/orlon/voice/transcribe`.
 */
export function encodeMonoWavBase64(samples: Float32Array, sampleRate: number): string {
  const numSamples = samples.length
  const buffer = new ArrayBuffer(44 + numSamples * 2)
  const view = new DataView(buffer)

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i))
    }
  }

  writeAscii(0, "RIFF")
  view.setUint32(4, 36 + numSamples * 2, true)
  writeAscii(8, "WAVE")
  writeAscii(12, "fmt ")
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // PCM format
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // byte rate
  view.setUint16(32, 2, true) // block align
  view.setUint16(34, 16, true) // bits per sample
  writeAscii(36, "data")
  view.setUint32(40, numSamples * 2, true)

  let offset = 44
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
    offset += 2
  }

  const bytes = new Uint8Array(buffer)
  let binary = ""
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function downsampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  const targetRate = 16000
  if (inputRate <= targetRate) return input
  const ratio = inputRate / targetRate
  const outLen = Math.round(input.length / ratio)
  const result = new Float32Array(outLen)
  let outIdx = 0
  let inIdx = 0
  while (outIdx < outLen) {
    const nextInIdx = Math.min(input.length, Math.round((outIdx + 1) * ratio))
    let sum = 0
    let count = 0
    for (let i = inIdx; i < nextInIdx; i++) {
      sum += input[i]
      count++
    }
    result[outIdx] = count > 0 ? sum / count : 0
    outIdx++
    inIdx = nextInIdx
  }
  return result
}

export function useVoiceRecorder(onTranscript: (text: string) => void) {
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [level, setLevel] = useState(0)
  const [voiceError, setVoiceError] = useState<string | null>(null)

  const streamRef = useRef<MediaStream | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const chunksRef = useRef<Float32Array[]>([])
  const speechRecRef = useRef<{ stop: () => void } | null>(null)
  const speechFallbackTextRef = useRef("")

  const cleanupAudio = useCallback(() => {
    processorRef.current?.disconnect()
    processorRef.current = null
    if (ctxRef.current) {
      void ctxRef.current.close()
      ctxRef.current = null
    }
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setLevel(0)
  }, [])

  const start = useCallback(async () => {
    setVoiceError(null)
    chunksRef.current = []
    speechFallbackTextRef.current = ""

    // Also run Chromium SpeechRecognition in parallel as an instant offline fallback
    const SR =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    if (typeof SR === "function") {
      try {
        const rec = new (SR as new () => {
          lang: string
          interimResults: boolean
          continuous: boolean
          onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null
          start: () => void
          stop: () => void
        })()
        rec.lang = "en-US"
        rec.interimResults = true
        rec.continuous = true
        rec.onresult = (event) => {
          let full = ""
          for (let i = 0; i < event.results.length; i++) {
            full += event.results[i][0].transcript + " "
          }
          speechFallbackTextRef.current = full.trim()
        }
        rec.start()
        speechRecRef.current = rec
      } catch {
        speechRecRef.current = null
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const ctx = new AudioContext()
      const source = ctx.createMediaStreamSource(stream)
      const processor = ctx.createScriptProcessor(4096, 1, 1)

      processor.onaudioprocess = (event) => {
        const channel = event.inputBuffer.getChannelData(0)
        chunksRef.current.push(new Float32Array(channel))
        let peak = 0
        for (let i = 0; i < channel.length; i++) {
          const abs = Math.abs(channel[i])
          if (abs > peak) peak = abs
        }
        setLevel(Math.min(1, peak * 3.5))
      }

      source.connect(processor)
      processor.connect(ctx.destination)

      streamRef.current = stream
      ctxRef.current = ctx
      processorRef.current = processor
      setRecording(true)
    } catch (err) {
      speechRecRef.current?.stop()
      speechRecRef.current = null
      setVoiceError(
        err instanceof Error ? err.message : "Microphone permission denied."
      )
    }
  }, [])

  const stop = useCallback(async () => {
    setRecording(false)
    speechRecRef.current?.stop()
    speechRecRef.current = null

    const sampleRate = ctxRef.current?.sampleRate ?? 48000
    const chunks = chunksRef.current
    chunksRef.current = []
    cleanupAudio()

    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0)
    if (totalLen === 0) {
      if (speechFallbackTextRef.current) {
        onTranscript(speechFallbackTextRef.current)
      }
      return
    }

    const merged = new Float32Array(totalLen)
    let offset = 0
    for (const c of chunks) {
      merged.set(c, offset)
      offset += c.length
    }

    const downsampled = downsampleTo16k(merged, sampleRate)
    const wavBase64 = encodeMonoWavBase64(downsampled, 16000)

    setTranscribing(true)
    try {
      const res = await window.oru.transcribeWav(wavBase64)
      if (res.ok && res.text) {
        onTranscript(res.text)
      } else if (speechFallbackTextRef.current) {
        onTranscript(speechFallbackTextRef.current)
      } else if (res.error) {
        setVoiceError(res.error)
      }
    } catch (err) {
      if (speechFallbackTextRef.current) {
        onTranscript(speechFallbackTextRef.current)
      } else {
        setVoiceError(err instanceof Error ? err.message : "Voice transcription failed.")
      }
    } finally {
      setTranscribing(false)
    }
  }, [cleanupAudio, onTranscript])

  const toggle = useCallback(() => {
    if (recording) {
      void stop()
    } else {
      void start()
    }
  }, [recording, start, stop])

  return { recording, transcribing, level, voiceError, start, stop, toggle }
}
