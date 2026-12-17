import { randomUUID } from "node:crypto"
import type {
  AgentSnapshot,
  OruPose,
  OverlayAnnotation,
  OverlayState,
  ScreenObservation,
  TimelineItem,
} from "../shared/types"
import { ComputerController } from "./computer-control"
import {
  resetOrlonModelCache,
  streamOrlonDeepSeek,
  type OpenAIMessage,
  type OpenAIToolCall,
  type OpenAIToolDefinition,
} from "./deepseek-client"
import {
  captureScreenObservation,
  formatObservationForDeepSeek,
} from "./screen-perception"
import { LocalStore } from "./store"
import { synthesizeOruVoice } from "./voice"

const MAX_STEPS = 14

export const SKYDIVE_TOOLS: OpenAIToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "observe_screen",
      description:
        "Capture a fresh snapshot of the user's screen, active window, cursor position, and visible UI element coordinates.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "mouse_click",
      description:
        "Click on the user's desktop at screen coordinates (x, y). Oru shows a brief highlight ring on screen where it clicks.",
      parameters: {
        type: "object",
        properties: {
          x: { type: "number" },
          y: { type: "number" },
          button: { type: "string", enum: ["left", "right", "middle"] },
          clicks: { type: "number" },
          label: { type: "string", description: "Short plain label like 'Compose'" },
        },
        required: ["x", "y"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "mouse_scroll",
      description: "Scroll vertically at screen coordinates (x, y).",
      parameters: {
        type: "object",
        properties: {
          x: { type: "number" },
          y: { type: "number" },
          deltaY: { type: "number", description: "Negative scrolls up, positive scrolls down" },
        },
        required: ["x", "y", "deltaY"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "type_text",
      description: "Type text into the currently focused field.",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string" },
        },
        required: ["text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "press_keys",
      description: "Press a keyboard shortcut or key (e.g. 'ctrl+l', 'alt+tab', 'enter').",
      parameters: {
        type: "object",
        properties: {
          combo: { type: "string" },
        },
        required: ["combo"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "open_app",
      description: "Open an application or an https:// URL.",
      parameters: {
        type: "object",
        properties: {
          target: { type: "string" },
        },
        required: ["target"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "annotate_screen",
      description:
        "Highlight a region, draw an arrow, or place a callout over the user's screen to guide them.",
      parameters: {
        type: "object",
        properties: {
          kind: { type: "string", enum: ["box", "arrow", "callout", "clear"] },
          x: { type: "number" },
          y: { type: "number" },
          width: { type: "number" },
          height: { type: "number" },
          fromX: { type: "number" },
          fromY: { type: "number" },
          toX: { type: "number" },
          toY: { type: "number" },
          label: { type: "string" },
          durationMs: { type: "number" },
        },
        required: ["kind"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "run_command",
      description:
        "Run a local shell command when it is faster and cleaner than clicking through menus.",
      parameters: {
        type: "object",
        properties: {
          command: { type: "string" },
        },
        required: ["command"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "speak",
      description: "Speak a short status update aloud while continuing to work.",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string" },
        },
        required: ["text"],
      },
    },
  },
]

const SYSTEM_PROMPT = `You are Oru, Orlon's calm, fast desktop assistant.
You can see the user's screen, highlight elements directly over apps, and perform desktop actions when asked.

Guidelines:
- Keep replies concise, natural, and plain (1-3 short sentences unless the user asks for detail).
- When asked to do something on the computer, act directly using your tools instead of only listing instructions.
- When asked to point something out or guide the user, use annotate_screen to highlight it cleanly on screen.
- Prefer exact coordinates from the visible elements list, or open_app / press_keys / run_command when cleaner.
- Never claim an action succeeded if the tool returned an error.`

function safeJsonParse(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function poseForTool(toolName: string): OruPose {
  switch (toolName) {
    case "observe_screen":
      return "search"
    case "annotate_screen":
      return "paint"
    case "run_command":
    case "open_app":
      return "build"
    case "speak":
      return "wave"
    default:
      return "work"
  }
}

function humanActionLabel(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case "observe_screen":
      return "Checking your screen"
    case "mouse_click": {
      const label = typeof args.label === "string" && args.label.trim() ? args.label.trim() : ""
      return label ? `Clicking ${label}` : "Clicking on screen"
    }
    case "mouse_scroll":
      return Number(args.deltaY ?? 0) < 0 ? "Scrolling up" : "Scrolling down"
    case "type_text":
      return "Typing text"
    case "press_keys":
      return `Pressing ${String(args.combo ?? "shortcut")}`
    case "open_app":
      return `Opening ${String(args.target ?? "app")}`
    case "annotate_screen":
      return args.kind === "clear" ? "Clearing highlights" : "Highlighting on screen"
    case "run_command":
      return "Running command"
    case "speak":
      return "Speaking"
    default:
      return "Working"
  }
}

export class SkydiveAgent {
  private readonly store: LocalStore
  private readonly controller = new ComputerController()
  private readonly onSnapshot: (snap: AgentSnapshot) => void
  private readonly onOverlay: (state: OverlayState) => void
  private readonly onSpeak: (payload: {
    text: string
    audioBase64?: string
    mimeType?: string
  }) => void

  private messages: OpenAIMessage[] = [{ role: "system", content: SYSTEM_PROMPT }]
  private timeline: TimelineItem[] = []
  private annotations: OverlayAnnotation[] = []
  private running = false
  private statusText = ""
  private pose: OruPose = "idle"
  private lastObservation: ScreenObservation | null = null
  private abortController: AbortController | null = null
  private runId = 0
  private overlayPruneTimer: NodeJS.Timeout | null = null

  constructor(opts: {
    store: LocalStore
    onSnapshot: (snap: AgentSnapshot) => void
    onOverlay: (state: OverlayState) => void
    onSpeak: (payload: { text: string; audioBase64?: string; mimeType?: string }) => void
  }) {
    this.store = opts.store
    this.onSnapshot = opts.onSnapshot
    this.onOverlay = opts.onOverlay
    this.onSpeak = opts.onSpeak

    this.overlayPruneTimer = setInterval(() => this.pruneExpiredAnnotations(), 400)
  }

  dispose(): void {
    this.interrupt()
    if (this.overlayPruneTimer) {
      clearInterval(this.overlayPruneTimer)
      this.overlayPruneTimer = null
    }
  }

  onAuthChanged(): void {
    resetOrlonModelCache()
    this.emitSnapshot()
  }

  getSnapshot(): AgentSnapshot {
    const settings = this.store.getSettings()
    const account = this.store.getAccount()
    return {
      running: this.running,
      statusText: this.statusText,
      pose: this.pose,
      account,
      authenticated: Boolean(this.store.getToken()),
      settings,
      timeline: this.timeline.slice(-50),
    }
  }

  emitSnapshot(): void {
    this.onSnapshot(this.getSnapshot())
  }

  private emitOverlay(cursorTarget?: { x: number; y: number } | null): void {
    const now = Date.now()
    this.annotations = this.annotations.filter((a) => a.expiresAt > now)
    this.onOverlay({
      active: this.running || this.annotations.length > 0,
      statusText: this.running ? this.statusText : "",
      annotations: [...this.annotations],
      cursorTarget: cursorTarget ?? null,
    })
  }

  private pruneExpiredAnnotations(): void {
    const before = this.annotations.length
    const now = Date.now()
    this.annotations = this.annotations.filter((a) => a.expiresAt > now)
    if (this.annotations.length !== before) {
      this.emitOverlay()
    }
  }

  private pushAnnotation(ann: OverlayAnnotation, cursorTarget?: { x: number; y: number }): void {
    this.annotations.push(ann)
    this.emitOverlay(cursorTarget)
  }

  clearAnnotations(): void {
    this.annotations = []
    this.emitOverlay(null)
  }

  clearConversation(): void {
    this.interrupt()
    this.messages = [{ role: "system", content: SYSTEM_PROMPT }]
    this.timeline = []
    this.annotations = []
    this.pose = "idle"
    this.statusText = ""
    this.emitOverlay(null)
    this.emitSnapshot()
  }

  interrupt(): void {
    this.runId++
    if (this.abortController) {
      this.abortController.abort()
      this.abortController = null
    }
    this.running = false
    this.pose = "idle"
    this.statusText = ""
    this.emitOverlay(null)
    this.emitSnapshot()
  }

  private async maybeSpeak(text: string, signal?: AbortSignal): Promise<void> {
    const settings = this.store.getSettings()
    if (!settings.voiceReplies || !text.trim()) return
    const result = await synthesizeOruVoice({
      text,
      token: this.store.getToken(),
      deviceId: this.store.getDeviceId(),
      signal,
    })
    if (signal?.aborted) return
    if (result.ok) {
      this.onSpeak({
        text,
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
      })
    }
  }

  async sendPrompt(rawPrompt: string): Promise<{ ok: boolean; error?: string }> {
    const prompt = rawPrompt.trim()
    if (!prompt) return { ok: false, error: "Empty prompt." }

    if (!this.store.getToken()) {
      return { ok: false, error: "Sign in with Orlon to continue." }
    }

    if (this.running) {
      this.interrupt()
    }

    const myRunId = ++this.runId
    const abort = new AbortController()
    this.abortController = abort

    this.running = true
    this.pose = "search"
    this.statusText = "Looking at your screen"
    this.timeline.push({
      id: randomUUID(),
      timestamp: Date.now(),
      kind: "user",
      text: prompt,
    })
    this.emitOverlay(null)
    this.emitSnapshot()

    try {
      const initialObs = await captureScreenObservation({
        includeFullScreenshot: false,
      })
      if (abort.signal.aborted || myRunId !== this.runId) return { ok: true }
      this.lastObservation = initialObs

      const screenContext = formatObservationForDeepSeek(initialObs)
      this.messages.push({
        role: "user",
        content: `${prompt}\n\n--- LIVE DESKTOP CONTEXT ---\n${screenContext}`,
      })

      if (this.messages.length > 32) {
        this.messages = [this.messages[0], ...this.messages.slice(-26)]
      }

      let finalReply = ""

      for (let step = 1; step <= MAX_STEPS; step++) {
        if (abort.signal.aborted || myRunId !== this.runId) break
        this.pose = "think"
        this.statusText = "Thinking"
        this.emitOverlay(null)
        this.emitSnapshot()

        const assistantId = randomUUID()
        let assistantAdded = false

        const result = await streamOrlonDeepSeek({
          orlonToken: this.store.getToken(),
          deviceId: this.store.getDeviceId(),
          messages: this.messages,
          tools: SKYDIVE_TOOLS,
          signal: abort.signal,
          callbacks: {
            onContentDelta: (delta) => {
              if (myRunId !== this.runId) return
              this.pose = "work"
              if (!assistantAdded) {
                assistantAdded = true
                this.timeline.push({
                  id: assistantId,
                  timestamp: Date.now(),
                  kind: "assistant",
                  text: delta,
                })
              } else {
                const item = this.timeline.find((t) => t.id === assistantId)
                if (item) item.text += delta
              }
              this.emitSnapshot()
            },
            onToolCallStart: (name) => {
              if (myRunId !== this.runId) return
              this.pose = poseForTool(name)
              this.emitSnapshot()
            },
          },
        })

        if (abort.signal.aborted || myRunId !== this.runId) break

        this.messages.push({
          role: "assistant",
          content: result.content || null,
          ...(result.toolCalls.length > 0 ? { tool_calls: result.toolCalls } : {}),
        })

        if (result.toolCalls.length === 0) {
          finalReply = result.content.trim()
          break
        }

        for (const call of result.toolCalls) {
          if (abort.signal.aborted || myRunId !== this.runId) break
          const toolResult = await this.executeToolCall(call, abort.signal)
          this.messages.push({
            role: "tool",
            tool_call_id: call.id,
            name: call.function.name,
            content: toolResult,
          })
        }
      }

      if (myRunId === this.runId && !abort.signal.aborted) {
        this.running = false
        this.pose = "wave"
        this.statusText = ""
        this.emitOverlay(null)
        this.emitSnapshot()

        if (finalReply) {
          void this.maybeSpeak(finalReply, abort.signal)
        }

        setTimeout(() => {
          if (myRunId === this.runId && !this.running) {
            this.pose = "idle"
            this.emitSnapshot()
          }
        }, 1600)
      }

      return { ok: true }
    } catch (err) {
      if (abort.signal.aborted || myRunId !== this.runId) {
        return { ok: true }
      }
      const message =
        err instanceof Error ? err.message : "Something went wrong. Try again."
      this.running = false
      this.pose = "error"
      this.statusText = ""
      this.timeline.push({
        id: randomUUID(),
        timestamp: Date.now(),
        kind: "error",
        text: message,
      })
      this.emitOverlay(null)
      this.emitSnapshot()
      return { ok: false, error: message }
    }
  }

  private async executeToolCall(
    call: OpenAIToolCall,
    signal: AbortSignal
  ): Promise<string> {
    const name = call.function.name
    const args = safeJsonParse(call.function.arguments)
    const label = humanActionLabel(name, args)
    const itemId = randomUUID()

    this.pose = poseForTool(name)
    this.statusText = label
    this.timeline.push({
      id: itemId,
      timestamp: Date.now(),
      kind: "action",
      text: label,
      status: "running",
    })
    this.emitOverlay(null)
    this.emitSnapshot()

    const displayW = this.lastObservation?.displayWidth ?? 1920
    const displayH = this.lastObservation?.displayHeight ?? 1080

    try {
      let output = ""

      switch (name) {
        case "observe_screen": {
          const obs = await captureScreenObservation({ includeFullScreenshot: false })
          this.lastObservation = obs
          output = formatObservationForDeepSeek(obs)
          break
        }

        case "mouse_click": {
          const x = Number(args.x ?? 0)
          const y = Number(args.y ?? 0)
          const button =
            args.button === "right" || args.button === "middle" ? args.button : "left"
          const clicks = Number(args.clicks ?? 1)
          const targetLabel =
            typeof args.label === "string" && args.label.trim()
              ? args.label.trim()
              : undefined

          this.pushAnnotation(
            {
              id: randomUUID(),
              kind: "ripple",
              x,
              y,
              label: targetLabel,
              expiresAt: Date.now() + 1400,
            },
            { x, y }
          )
          output = await this.controller.click({
            x,
            y,
            displayW,
            displayH,
            button,
            clicks,
          })
          break
        }

        case "mouse_scroll": {
          const x = Number(args.x ?? Math.round(displayW / 2))
          const y = Number(args.y ?? Math.round(displayH / 2))
          const deltaY = Number(args.deltaY ?? 3)
          output = await this.controller.scroll({ x, y, displayW, displayH, deltaY })
          break
        }

        case "type_text": {
          output = await this.controller.typeText(
            typeof args.text === "string" ? args.text : ""
          )
          break
        }

        case "press_keys": {
          output = await this.controller.pressKeys(
            typeof args.combo === "string" ? args.combo : ""
          )
          break
        }

        case "open_app": {
          output = await this.controller.openAppOrUrl(
            typeof args.target === "string" ? args.target : ""
          )
          break
        }

        case "annotate_screen": {
          const kind = typeof args.kind === "string" ? args.kind : "clear"
          const durationMs = Math.max(
            1400,
            Math.min(20_000, Number(args.durationMs ?? 5500))
          )
          const expiresAt = Date.now() + durationMs

          if (kind === "clear") {
            this.clearAnnotations()
            output = "Cleared screen highlights."
          } else if (kind === "box") {
            this.pushAnnotation({
              id: randomUUID(),
              kind: "box",
              x: Number(args.x ?? 100),
              y: Number(args.y ?? 100),
              width: Math.max(24, Number(args.width ?? 160)),
              height: Math.max(24, Number(args.height ?? 60)),
              label: typeof args.label === "string" ? args.label : undefined,
              expiresAt,
            })
            output = "Highlighted region."
          } else if (kind === "arrow") {
            this.pushAnnotation({
              id: randomUUID(),
              kind: "arrow",
              fromX: Number(args.fromX ?? 200),
              fromY: Number(args.fromY ?? 200),
              toX: Number(args.toX ?? 400),
              toY: Number(args.toY ?? 300),
              label: typeof args.label === "string" ? args.label : undefined,
              expiresAt,
            })
            output = "Drew pointer arrow."
          } else if (kind === "callout") {
            this.pushAnnotation({
              id: randomUUID(),
              kind: "callout",
              x: Number(args.x ?? 200),
              y: Number(args.y ?? 200),
              text: typeof args.label === "string" ? args.label : "Here",
              expiresAt,
            })
            output = "Added screen callout."
          }
          break
        }

        case "run_command": {
          output = await this.controller.runShellCommand(
            typeof args.command === "string" ? args.command : ""
          )
          break
        }

        case "speak": {
          const text = typeof args.text === "string" ? args.text : ""
          await this.maybeSpeak(text, signal)
          output = "Spoken."
          break
        }

        default:
          output = `Unknown action: ${name}`
      }

      const item = this.timeline.find((t) => t.id === itemId)
      if (item) item.status = "done"
      this.emitSnapshot()
      return output
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const item = this.timeline.find((t) => t.id === itemId)
      if (item) {
        item.status = "error"
        item.text = `${label} — couldn't complete`
      }
      this.emitSnapshot()
      return `Tool error: ${msg}`
    }
  }
}
