"use client"

import { toast } from "@/components/ui/toast"
import { csrfToken } from "@/lib/fetch"
import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Voice typing.
 * - Signed in: the microphone is recorded and transcribed by Orlon's own
 *   speech to text (works in every browser, counts against voice limits).
 * - Guests: the browser's live dictation, where the browser has it.
 * Either way an AnalyserNode follows the microphone so the composer can draw
 * a live wave of the voice.
 */

type SpeechResultEvent = {
  resultIndex: number
  results: {
    isFinal: boolean
    length: number
    [index: number]: { transcript: string }
  }[]
}
type SpeechRecognitionLike = {
  continuous: boolean
  interimResults: boolean
  lang: string
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechResultEvent) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

function browserRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return w.SpeechRecognition || w.webkitSpeechRecognition || null
}

/** Orlon accepts recordings up to about two minutes. */
const MAX_MS = 115_000
const RATE = 16_000

/** Any recording the browser made, as 16 kHz mono 16-bit WAV. */
async function toWav(blob: Blob): Promise<Blob> {
  const data = await blob.arrayBuffer()
  const ctx = new AudioContext()
  let decoded: AudioBuffer
  try {
    decoded = await ctx.decodeAudioData(data)
  } finally {
    void ctx.close()
  }
  const frames = Math.max(1, Math.ceil(decoded.duration * RATE))
  const offline = new OfflineAudioContext(1, frames, RATE)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start()
  const pcm = (await offline.startRendering()).getChannelData(0)
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2))
  const text = (at: number, s: string) =>
    [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)))
  text(0, "RIFF")
  out.setUint32(4, 36 + pcm.length * 2, true)
  text(8, "WAVE")
  text(12, "fmt ")
  out.setUint32(16, 16, true)
  out.setUint16(20, 1, true)
  out.setUint16(22, 1, true)
  out.setUint32(24, RATE, true)
  out.setUint32(28, RATE * 2, true)
  out.setUint16(32, 2, true)
  out.setUint16(34, 16, true)
  text(36, "data")
  out.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]))
    out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true)
  }
  return new Blob([out.buffer], { type: "audio/wav" })
}

const micError = (error: unknown) => {
  const name = (error as { name?: string })?.name || ""
  if (name === "NotAllowedError" || name === "SecurityError")
    return {
      title: "Microphone access was denied.",
      description: "Allow microphone access in your browser, then try again.",
    }
  if (name === "NotFoundError")
    return {
      title: "No microphone was found.",
      description: "Connect a microphone and try again.",
    }
  return {
    title: "The microphone couldn't start.",
    description: "Please try again.",
  }
}

type Options = {
  value: string
  onValueChange: (value: string) => void
  focusCaret?: () => void
  /** Orlon speech to text needs an account; guests use the browser's. */
  signedIn?: boolean
}

export type DictationState = "idle" | "listening" | "transcribing"

export function useDictation({
  value,
  onValueChange,
  focusCaret,
  signedIn = false,
}: Options) {
  const [state, setState] = useState<DictationState>("idle")
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)
  const [startedAt, setStartedAt] = useState(0)
  const valueRef = useRef(value)
  const baseRef = useRef("")
  const streamRef = useRef<MediaStream | null>(null)
  const audioRef = useRef<AudioContext | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const limitRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelledRef = useRef(false)

  useEffect(() => {
    valueRef.current = value
  }, [value])

  const append = useCallback(
    (transcript: string) => {
      const base = baseRef.current.trimEnd()
      const text = transcript.trim()
      onValueChange(text ? (base ? `${base} ${text}` : text) : base)
    },
    [onValueChange]
  )

  // Only refocus the field after async work (permission prompt, transcription)
  // if it held focus when dictation started, or the pointer is precise.
  // Otherwise a late focus() steals focus and re-raises the phone keyboard.
  const hadFocusRef = useRef(false)
  const focusCaretRef = useRef(focusCaret)
  useEffect(() => {
    focusCaretRef.current = focusCaret
  }, [focusCaret])
  const refocus = useCallback(() => {
    const precise =
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches
    if (hadFocusRef.current || precise) focusCaretRef.current?.()
  }, [])

  /** Releases the microphone and the meter. */
  const release = useCallback(() => {
    if (limitRef.current) clearTimeout(limitRef.current)
    limitRef.current = null
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    void audioRef.current?.close().catch(() => {})
    audioRef.current = null
    setAnalyser(null)
  }, [])



  useEffect(
    () => () => {
      cancelledRef.current = true
      recognitionRef.current?.abort()
      if (recorderRef.current?.state === "recording") recorderRef.current.stop()
      release()
    },
    [release]
  )

  const transcribe = useCallback(
    async (recording: Blob) => {
      setState("transcribing")
      try {
        const wav = await toWav(recording)
        const reply = await fetch("/api/orlon/voice/transcribe", {
          method: "POST",
          headers: { "Content-Type": "audio/wav", "x-csrf-token": csrfToken() },
          body: wav,
        })
        const data = await reply.json().catch(() => null)
        if (!reply.ok)
          throw new Error(data?.error || "Voice typing didn't work.")
        if (!cancelledRef.current) {
          append(String(data?.text || ""))
          refocus()
        }
      } catch (error) {
        toast({
          title:
            error instanceof Error
              ? error.message
              : "Voice typing didn't work.",
          status: "error",
        })
      } finally {
        setState("idle")
      }
    },
    [append, refocus]
  )

  const stop = useCallback(() => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop() // onstop transcribes
    } else if (recognitionRef.current) {
      recognitionRef.current.stop()
    }
  }, [])

  const start = useCallback(async () => {
    if (state !== "idle") return
    // Remember whether the field held focus, so a late refocus after the
    // permission prompt doesn't steal it from wherever the person has moved.
    const active = document.activeElement
    hadFocusRef.current =
      !!active &&
      active !== document.body &&
      (active.tagName === "TEXTAREA" || active.tagName === "INPUT")
    // Put the caret in the field before the permission prompt, so dictated
    // words land where the person expects even if the prompt takes a moment.
    focusCaret?.()
    const Recognition = browserRecognition()
    const canRecord =
      typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices
    if (!signedIn && !Recognition) {
      toast({
        title: "Sign in to use voice typing.",
        description: "Your browser doesn't have built-in dictation.",
        status: "info",
      })
      return
    }
    if (signedIn && !canRecord) {
      toast({ title: "This browser can't record audio.", status: "error" })
      return
    }

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch (error) {
      toast({ ...micError(error), status: "error" })
      return
    }
    cancelledRef.current = false
    streamRef.current = stream
    baseRef.current = valueRef.current

    // The meter behind the wave.
    try {
      const audio = new AudioContext()
      const node = audio.createAnalyser()
      node.fftSize = 512
      node.smoothingTimeConstant = 0.6
      audio.createMediaStreamSource(stream).connect(node)
      audioRef.current = audio
      setAnalyser(node)
    } catch {
      setAnalyser(null)
    }

    if (signedIn) {
      const recorder = new MediaRecorder(stream)
      chunksRef.current = []
      recorder.ondataavailable = (e) =>
        e.data.size && chunksRef.current.push(e.data)
      recorder.onstop = () => {
        recorderRef.current = null
        const recording = new Blob(chunksRef.current, {
          type: recorder.mimeType,
        })
        release()
        if (cancelledRef.current || recording.size < 1000) {
          setState("idle")
          return
        }
        void transcribe(recording)
      }
      recorderRef.current = recorder
      recorder.start(250)
      limitRef.current = setTimeout(() => {
        toast({ title: "Stopped at two minutes.", status: "info" })
        if (recorder.state === "recording") recorder.stop()
      }, MAX_MS)
    } else if (Recognition) {
      const recognition = new Recognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = navigator.language || "en-US"
      let finalText = ""
      recognition.onresult = (event) => {
        let interim = ""
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          const text = result?.[0]?.transcript || ""
          if (result?.isFinal) finalText += text
          else interim += text
        }
        append(finalText + interim)
      }
      recognition.onerror = (event) => {
        const error = event.error || ""
        if (error === "aborted" || error === "no-speech") return
        toast({
          title:
            error === "not-allowed" || error === "service-not-allowed"
              ? "Microphone access was denied."
              : "Dictation couldn't continue.",
          description:
            error === "network"
              ? "Your browser's dictation needs a connection. Sign in to use Orlon's voice typing."
              : "Please try again.",
          status: "error",
        })
      }
      recognition.onend = () => {
        recognitionRef.current = null
        release()
        setState("idle")
      }
      recognitionRef.current = recognition
      try {
        recognition.start()
      } catch {
        recognitionRef.current = null
        release()
        toast({ title: "Dictation couldn't start.", status: "error" })
        return
      }
    }
    setStartedAt(Date.now())
    setState("listening")
    refocus()
    // focusCaret changes identity each render in callers; refocus reads it
    // through a ref, so this dep is intentionally omitted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, signedIn, append, refocus, release, transcribe])

  const toggle = useCallback(() => {
    if (state === "listening") stop()
    else if (state === "idle") void start()
  }, [state, start, stop])

  /** Stops without transcribing. */
  const cancel = useCallback(() => {
    cancelledRef.current = true
    recognitionRef.current?.abort()
    if (recorderRef.current?.state === "recording") recorderRef.current.stop()
    else release()
    setState("idle")
  }, [release])

  return {
    state,
    isListening: state === "listening",
    isTranscribing: state === "transcribing",
    analyser,
    startedAt,
    toggle,
    stop,
    cancel,
  }
}
