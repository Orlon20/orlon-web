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

export type BackendMode = "orlon" | "gpurouter" | "martllm" | "custom"

export interface OrlonAccount {
  username: string
  email?: string
  plan?: string | null
  avatarUrl?: string
}

export interface AppSettings {
  backendMode: BackendMode
  orlonOrigin: string
  orlonApiOrigin: string
  model: string
  fallbackApiKey: string
  customBaseUrl: string
  attachScreenshots: boolean
  visionHelperModel: string
  voiceReplies: boolean
  autoListen: boolean
  maxSteps: number
  oruAccessory: OruAccessory
  oruTint: OruTint
  hotkey: string
}

export const DEFAULT_SETTINGS: AppSettings = {
  backendMode: "orlon",
  orlonOrigin: "https://orlon.org",
  orlonApiOrigin: "https://api.orlon.org",
  model: "gpurouter:deepseek/deepseek-v4-flash",
  fallbackApiKey: "",
  customBaseUrl: "https://gpurouter.io/v1",
  attachScreenshots: false,
  visionHelperModel: "",
  voiceReplies: true,
  autoListen: false,
  maxSteps: 16,
  oruAccessory: "headphones",
  oruTint: "sky",
  hotkey: "CommandOrControl+Shift+O",
}

export interface DeepSeekModelPreset {
  id: string
  label: string
  modes: BackendMode[]
  description: string
}

export const DEEPSEEK_MODEL_PRESETS: DeepSeekModelPreset[] = [
  {
    id: "gpurouter:deepseek/deepseek-v4-flash",
    label: "DeepSeek V4 Flash (Orlon)",
    modes: ["orlon"],
    description: "Fast reasoning & tool calling on Orlon (1M context).",
  },
  {
    id: "gpurouter:deepseek/deepseek-r1-0528",
    label: "DeepSeek R1 (Orlon)",
    modes: ["orlon"],
    description: "Flagship DeepSeek reasoning routed through Orlon.",
  },
  {
    id: "martllm:deepseek/deepseek-v4-flash",
    label: "DeepSeek V4 Flash (Orlon MartLLM)",
    modes: ["orlon"],
    description: "DeepSeek V4 Flash via Orlon's MartLLM gateway.",
  },
  {
    id: "deepseek/deepseek-v4-flash",
    label: "DeepSeek V4 Flash (Direct Gateway)",
    modes: ["gpurouter", "martllm", "custom"],
    description: "Direct GPU Router / MartLLM DeepSeek V4 Flash route.",
  },
  {
    id: "deepseek/deepseek-r1-0528",
    label: "DeepSeek R1 (Direct Gateway)",
    modes: ["gpurouter", "martllm", "custom"],
    description: "Direct GPU Router / MartLLM DeepSeek R1 route.",
  },
  {
    id: "deepseek-v3",
    label: "DeepSeek V3 (Direct Gateway)",
    modes: ["gpurouter", "martllm", "custom"],
    description: "Lightweight DeepSeek V3 route.",
  },
]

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
  kind: "user" | "assistant" | "reasoning" | "tool" | "error" | "system"
  title?: string
  text: string
  status?: "running" | "done" | "error"
}

export interface AgentSnapshot {
  running: boolean
  statusText: string
  pose: OruPose
  step: number
  maxSteps: number
  account: OrlonAccount | null
  authenticated: boolean
  settings: AppSettings
  timeline: TimelineItem[]
  lastThumbnail?: string
  capabilities: {
    platform: string
    sessionType: string
    pointerTool: string
    keyboardTool: string
    ocrAvailable: boolean
    atspiAvailable: boolean
    notes: string[]
  }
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
  capturePreview: () => Promise<{ thumbnailDataUrl?: string; activeWindow: string; elementCount: number }>
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  signInWithOrlon: () => Promise<AuthResult>
  signOutOrlon: () => Promise<void>
  transcribeWav: (wavBase64: string) => Promise<TranscribeResult>
  speakText: (text: string) => Promise<SpeakResult>
  setHudExpanded: (expanded: boolean) => Promise<void>
  hideHud: () => Promise<void>
  quitApp: () => Promise<void>
  onSnapshot: (cb: (snapshot: AgentSnapshot) => void) => () => void
  onOverlayState: (cb: (state: OverlayState) => void) => () => void
  onSpeakAudio: (cb: (payload: { text: string; audioBase64?: string; mimeType?: string }) => void) => () => void
  onFocusInput: (cb: () => void) => () => void
}

declare global {
  interface Window {
    oru: OruBridge
  }
}
