export type OruPose =
  | "idle"
  | "walk"
  | "sit"
  | "look"
  | "stretch"
  | "watch"
  | "think"
  | "work"
  | "build"
  | "search"
  | "research"
  | "paint"
  | "sleep"
  | "error"
  | "wave"
  | "jump"
  | "dance"
  | "jam"

export type OruFacing = "left" | "right"
export type OruAccessory =
  | "none"
  | "cap"
  | "headphones"
  | "glasses"
  | "crown"
  | "hardhat"
  | "santa"
export type OruTint = "auto" | "sky" | "emerald" | "amber" | "violet" | "rose"

export interface OrlonAccount {
  username: string
  email?: string
  plan?: string | null
  avatarUrl?: string
}

/**
 * Public user preferences only. The AI model and backend are managed
 * automatically by Orlon (always using Orlon Code's DeepSeek route).
 */
export interface AppSettings {
  voiceReplies: boolean
  oruAccessory: OruAccessory
  oruTint: OruTint
  hotkey: string
}

export const DEFAULT_SETTINGS: AppSettings = {
  voiceReplies: true,
  oruAccessory: "none",
  oruTint: "auto",
  hotkey: "CommandOrControl+Shift+O",
}

export const ORLON_WEB_ORIGIN = (
  process.env.ORLON_ORIGIN?.trim() || "https://orlon.org"
).replace(/\/$/, "")

export const ORLON_API_ORIGIN = (
  process.env.ORLON_API_ORIGIN?.trim() || "https://api.orlon.org"
).replace(/\/$/, "")

/** Default fallback DeepSeek model matching Orlon Code's catalog. */
export const DEFAULT_ORLON_DEEPSEEK_MODEL = "gpurouter:deepseek/deepseek-v4-flash"

export interface UiElementBox {
  id: number
  source: "atspi" | "ocr" | "window"
  role: string
  name: string
  x: number
  y: number
  width: number
  height: number
  centerX: number
  centerY: number
}

export interface ScreenObservation {
  capturedAt: number
  displayWidth: number
  displayHeight: number
  scaleFactor: number
  cursorX: number
  cursorY: number
  activeWindow: string
  openWindows: string[]
  clipboardPreview: string
  elements: UiElementBox[]
  screenshotDataUrl?: string
  thumbnailDataUrl?: string
  perceptionNotes: string[]
}

export type OverlayAnnotation =
  | {
      id: string
      kind: "box"
      x: number
      y: number
      width: number
      height: number
      label?: string
      color?: string
      expiresAt: number
    }
  | {
      id: string
      kind: "ripple"
      x: number
      y: number
      label?: string
      color?: string
      expiresAt: number
    }
  | {
      id: string
      kind: "arrow"
      fromX: number
      fromY: number
      toX: number
      toY: number
      label?: string
      color?: string
      expiresAt: number
    }
  | {
      id: string
      kind: "callout"
      x: number
      y: number
      text: string
      color?: string
      expiresAt: number
    }

export interface OverlayState {
  active: boolean
  statusText: string
  annotations: OverlayAnnotation[]
  cursorTarget?: { x: number; y: number } | null
}

export interface TimelineItem {
  id: string
  timestamp: number
  kind: "user" | "assistant" | "action" | "error"
  text: string
  status?: "running" | "done" | "error"
}

export interface AgentSnapshot {
  running: boolean
  statusText: string
  pose: OruPose
  account: OrlonAccount | null
  authenticated: boolean
  settings: AppSettings
  timeline: TimelineItem[]
}

export interface AuthResult {
  ok: boolean
  account?: OrlonAccount
  error?: string
}

export interface TranscribeResult {
  ok: boolean
  text?: string
  error?: string
}

export interface SpeakResult {
  ok: boolean
  audioBase64?: string
  mimeType?: string
  usedLocal?: boolean
  error?: string
}

export interface OruBridge {
  getSnapshot: () => Promise<AgentSnapshot>
  sendPrompt: (prompt: string) => Promise<{ ok: boolean; error?: string }>
  interrupt: () => Promise<void>
  clearConversation: () => Promise<void>
  clearAnnotations: () => Promise<void>
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  signInWithOrlon: () => Promise<AuthResult>
  signOutOrlon: () => Promise<void>
  transcribeWav: (wavBase64: string) => Promise<TranscribeResult>
  speakText: (text: string) => Promise<SpeakResult>
  setHudMode: (mode: "signin" | "compact" | "expanded") => Promise<void>
  hideHud: () => Promise<void>
  quitApp: () => Promise<void>
  onSnapshot: (cb: (snapshot: AgentSnapshot) => void) => () => void
  onOverlayState: (cb: (state: OverlayState) => void) => () => void
  onSpeakAudio: (
    cb: (payload: { text: string; audioBase64?: string; mimeType?: string }) => void
  ) => () => void
  onFocusInput: (cb: () => void) => () => void
}

declare global {
  interface Window {
    oru: OruBridge
  }
}
