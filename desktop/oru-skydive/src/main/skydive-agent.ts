import { randomUUID } from "node:crypto"
import type {
  AgentSnapshot,
  AppSettings,
  OruPose,
  OverlayAnnotation,
  OverlayState,
  ScreenObservation,
  TimelineItem,
} from "../shared/types"
import { ComputerController } from "./computer-control"
import {
  streamDeepSeekChat,
  type OpenAIMessage,
  type OpenAIToolCall,
  type OpenAIToolDefinition,
} from "./deepseek-client"
import {
  captureScreenObservation,
  formatObservationForDeepSeek,
  probePerceptionTools,
} from "./screen-perception"
import { LocalStore } from "./store"
import { synthesizeOruVoice } from "./voice"

export const SKYDIVE_TOOLS: OpenAIToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "observe_screen",
      description:
        "Capture a fresh snapshot of the user's screen, active window, cursor position, and visible UI element coordinates.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function",
    function: {
      name: "mouse_click",
      description:
        "Click on the user's desktop at screen coordinates (x, y). Oru automatically highlights and ripples the click target on the Skydive overlay.",
      parameters: {
        type: "object",
        properties: {
          x: { type: "number", description: "X pixel coordinate on screen" },
          y: { type: "number", description: "Y pixel coordinate on screen" },
          button: {
            type: "string",
            enum: ["left", "right", "middle"],
            description: "Mouse button (default left)",
          },
          clicks: {
            type: "number",
            description: "Number of clicks (1 for single click, 2 for double click)",
          },
          label: {
            type: "string",
            description: "Short label shown on the screen overlay while clicking",
          },
        },
        required: ["x", "y"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "mouse_scroll",
      description: "Scroll the mouse wheel vertically at screen coordinates (x, y).",
      parameters: {
        type: "object",
        properties: {
          x: { type: "number" },
          y: { type: "number" },
          deltaY: {
            type: "number",
            description: "Negative scrolls up, positive scrolls down (e.g. -4 or 5)",
          },
        },
        required: ["x", "y", "deltaY"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "type_text",
      description: "Type text into the currently focused application field.",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string", description: "Exact text to type" },
        },
        required: ["text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "press_keys",
      description:
        "Press a keyboard shortcut or key (e.g. 'ctrl+l', 'alt+tab', 'enter', 'ctrl+shift+t', 'super').",
      parameters: {
        type: "object",
        properties: {
          combo: { type: "string", description: "Key combo separated by +" },
        },
        required: ["combo"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "open_app",
      description: "Launch an application binary/name or open an https:// URL in the default browser.",
      parameters: {
        type: "object",
        properties: {
          target: { type: "string", description: "Application name/command or https:// URL" },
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
        "Draw a Skydive visual annotation directly over the user's screen (highlight box, arrow, or callout badge) to guide them or show what you are inspecting.",
      parameters: {
        type: "object",
        properties: {
          kind: {
            type: "string",
            enum: ["box", "arrow", "callout", "clear"],
          },
          x: { type: "number" },
          y: { type: "number" },
          width: { type: "number" },
          height: { type: "number" },
          fromX: { type: "number" },
          fromY: { type: "number" },
          toX: { type: "number" },
          toY: { type: "number" },
          label: { type: "string" },
          color: {
            type: "string",
            description: "Hex accent color like #38bdf8, #10b981, #f59e0b, #f43f5e",
          },
          durationMs: {
            type: "number",
            description: "How long the annotation stays visible (default 5500ms)",
          },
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
        "Run a local shell command to inspect files, open tools, query system info, or automate tasks directly when faster than clicking.",
      parameters: {
        type: "object",
        properties: {
          command: { type: "string", description: "Shell command to run" },
        },
        required: ["command"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "speak",
      description:
        "Say a brief real-time spoken update to the user aloud while you continue working.",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string", description: "Short natural spoken sentence" },
        },
        required: ["text"],
      },
    },
  },
]

const SYSTEM_PROMPT = `You are Oru, Orlon's live Skydive desktop assistant powered by DeepSeek.
You sit directly on the user's desktop, see their live screen state, draw real-time visual overlays/highlights on top of apps, and control the computer smoothly when asked.

Guidelines:
- Be fast, calm, concise, and helpful. Speak like a sharp desktop copilot (1-3 short sentences for replies unless asked for detail).
- When the user asks you to DO something on their computer, take action directly using your tools instead of only explaining how.
- When the user asks "where is X" or asks to be guided, use \`annotate_screen\` (box/arrow/callout) to visibly point out elements on their screen!
- Prefer exact coordinates from the Visible Interactive / Text Elements list, or fast \`open_app\` / \`press_keys\` / \`run_command\` when cleaner and more reliable than blind clicking.
- After performing UI actions that change the screen, call \`observe_screen\` if you need to verify the result before the next step.
- Never claim you clicked or ran something unless the tool call actually succeeded. If an OS driver (like ydotoold on Wayland) reports an error, tell the user the exact fix briefly.
- Keep spoken/final responses crisp and free of raw JSON.`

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
  private statusText = "Ready — press Ctrl+Shift+O or speak to Oru"
  private pose: OruPose = "idle"
  private step = 0
  private lastObservation: ScreenObservation | null = null
  private abortController: AbortController | null = null
  private runId = 0
  private capabilities: AgentSnapshot["capabilities"] = {
    platform: process.platform,
    sessionType: process.env.XDG_SESSION_TYPE || process.platform,
    pointerTool: "checking...",
    keyboardTool: "checking...",
    ocrAvailable: false,
    atspiAvailable: false,
    notes: [],
  }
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

    void this.refreshCapabilities()
    this.overlayPruneTimer = setInterval(() => this.pruneExpiredAnnotations(), 450)
  }

  dispose(): void {
    this.interrupt()
    if (this.overlayPruneTimer) {
      clearInterval(this.overlayPruneTimer)
      this.overlayPruneTimer = null
    }
  }

  async refreshCapabilities(): Promise<void> {
    const [ctrl, perc] = await Promise.all([
      this.controller.getCapabilities(),
      probePerceptionTools(),
    ])
    this.capabilities = {
      platform: ctrl.platform,
      sessionType: ctrl.sessionType,
      pointerTool: ctrl.pointerTool,
      keyboardTool: ctrl.keyboardTool,
      ocrAvailable: perc.ocrAvailable,
      atspiAvailable: perc.atspiAvailable,
      notes: ctrl.notes,
    }
    this.emitSnapshot()
  }

  getSnapshot(): AgentSnapshot {
    const settings = this.store.getSettings()
    const account = this.store.getAccount()
    const authenticated =
      settings.backendMode === "orlon"
        ? Boolean(this.store.getToken())
        : Boolean(settings.fallbackApiKey.trim())
    return {
      running: this.running,
      statusText: this.statusText,
      pose: this.pose,
      step: this.step,
      maxSteps: settings.maxSteps,
      account,
      authenticated,
      settings,
      timeline: this.timeline.slice(-60),
      lastThumbnail: this.lastObservation?.thumbnailDataUrl,
      capabilities: this.capabilities,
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
    this.statusText = "Fresh session ready"
    this.emitOverlay(null)
    this.emitSnapshot()
  }

  interrupt(): void {
    this.runId++
    if (this.abortController) {
      this.abortController.abort()
      this.abortController = null
    }
    const wasRunning = this.running
    this.running = false
    this.step = 0
    this.pose = "idle"
    if (wasRunning) {
      this.statusText = "Paused by user"
      this.timeline.push({
        id: randomUUID(),
        timestamp: Date.now(),
        kind: "system",
        text: "Interrupted active Skydive task.",
      })
    }
    this.emitOverlay(null)
    this.emitSnapshot()
  }

  async capturePreview(): Promise<{
    thumbnailDataUrl?: string
    activeWindow: string
    elementCount: number
  }> {
    const obs = await captureScreenObservation({ includeFullScreenshot: false })
    this.lastObservation = obs
    this.emitSnapshot()
    return {
      thumbnailDataUrl: obs.thumbnailDataUrl,
      activeWindow: obs.activeWindow,
      elementCount: obs.elements.length,
    }
  }

  private async maybeSpeak(text: string, signal?: AbortSignal): Promise<void> {
    const settings = this.store.getSettings()
    if (!settings.voiceReplies || !text.trim()) return
    const result = await synthesizeOruVoice({
      text,
      settings,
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

  private async describeScreenWithVisionHelper(
    obs: ScreenObservation,
    settings: AppSettings,
    signal: AbortSignal
  ): Promise<string> {
    if (!settings.visionHelperModel.trim() || !obs.screenshotDataUrl) return ""
    try {
      const result = await streamDeepSeekChat({
        settings,
        orlonToken: this.store.getToken(),
        deviceId: this.store.getDeviceId(),
        overrideModel: settings.visionHelperModel.trim(),
        temperature: 0.1,
        maxTokens: 600,
        signal,
        messages: [
          {
            role: "system",
            content:
              "Describe the visible desktop screen concisely for a computer-use assistant. List key apps, text, buttons, and approximate (x, y) pixel positions relative to the given screen size.",
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Screen dimensions: ${obs.displayWidth}x${obs.displayHeight}. Summarize what is on screen and key clickable targets.`,
              },
              {
                type: "image_url",
                image_url: { url: obs.screenshotDataUrl, detail: "low" },
              },
            ],
          },
        ],
      })
      return result.content.trim()
    } catch {
      return ""
    }
  }

  async sendPrompt(rawPrompt: string): Promise<{ ok: boolean; error?: string }> {
    const prompt = rawPrompt.trim()
    if (!prompt) return { ok: false, error: "Empty prompt." }

    // Interrupt any currently running Skydive loop so user can steer Oru live!
    if (this.running) {
      this.interrupt()
    }

    const myRunId = ++this.runId
    const abort = new AbortController()
    this.abortController = abort
    const settings = this.store.getSettings()

    this.running = true
    this.step = 0
    this.pose = "search"
    this.statusText = "Looking at your screen..."
    this.timeline.push({
      id: randomUUID(),
      timestamp: Date.now(),
      kind: "user",
      text: prompt,
    })
    this.emitOverlay(null)
    this.emitSnapshot()

    try {
      const wantsVisionImg =
        settings.attachScreenshots || Boolean(settings.visionHelperModel.trim())
      const initialObs = await captureScreenObservation({
        includeFullScreenshot: wantsVisionImg,
      })
      if (abort.signal.aborted || myRunId !== this.runId) return { ok: true }
      this.lastObservation = initialObs

      let screenContext = formatObservationForDeepSeek(initialObs)
      if (settings.visionHelperModel.trim() && initialObs.screenshotDataUrl) {
        this.statusText = "Analyzing screen visual layout..."
        this.emitSnapshot()
        const visionSummary = await this.describeScreenWithVisionHelper(
          initialObs,
          settings,
          abort.signal
        )
        if (visionSummary) {
          screenContext += `\n\nVisual Summary:\n${visionSummary}`
        }
      }

      const userText = `${prompt}\n\n--- LIVE DESKTOP CONTEXT ---\n${screenContext}`
      if (settings.attachScreenshots && initialObs.screenshotDataUrl) {
        this.messages.push({
          role: "user",
          content: [
            { type: "text", text: userText },
            {
              type: "image_url",
              image_url: { url: initialObs.screenshotDataUrl, detail: "low" },
            },
          ],
        })
      } else {
        this.messages.push({ role: "user", content: userText })
      }

      // Trim history cleanly to stay snappy
      if (this.messages.length > 36) {
        this.messages = [this.messages[0], ...this.messages.slice(-30)]
      }

      let finalSpokenReply = ""

      for (let step = 1; step <= settings.maxSteps; step++) {
        if (abort.signal.aborted || myRunId !== this.runId) break
        this.step = step
        this.pose = "think"
        this.statusText = `DeepSeek reasoning (step ${step})...`
        this.emitOverlay(null)
        this.emitSnapshot()

        const reasoningId = randomUUID()
        const assistantId = randomUUID()
        let reasoningAdded = false
        let assistantAdded = false

        const result = await streamDeepSeekChat({
          settings,
          orlonToken: this.store.getToken(),
          deviceId: this.store.getDeviceId(),
          messages: this.messages,
          tools: SKYDIVE_TOOLS,
          signal: abort.signal,
          callbacks: {
            onReasoningDelta: (delta) => {
              if (myRunId !== this.runId) return
              if (!reasoningAdded) {
                reasoningAdded = true
                this.timeline.push({
                  id: reasoningId,
                  timestamp: Date.now(),
                  kind: "reasoning",
                  title: "DeepSeek reasoning",
                  text: delta,
                })
              } else {
                const item = this.timeline.find((t) => t.id === reasoningId)
                if (item) item.text += delta
              }
              this.emitSnapshot()
            },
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
              this.statusText = `Preparing ${name}...`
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
          finalSpokenReply = result.content.trim()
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
        this.pose = "dance"
        this.statusText = "Done"
        this.emitOverlay(null)
        this.emitSnapshot()

        if (finalSpokenReply) {
          void this.maybeSpeak(finalSpokenReply, abort.signal)
        }

        setTimeout(() => {
          if (myRunId === this.runId && !this.running) {
            this.pose = "idle"
            this.statusText = "Ready — press Ctrl+Shift+O or speak to Oru"
            this.emitSnapshot()
          }
        }, 2800)
      }

      return { ok: true }
    } catch (err) {
      if (abort.signal.aborted || myRunId !== this.runId) {
        return { ok: true }
      }
      const message =
        err instanceof Error ? err.message : "Oru encountered an unexpected error."
      this.running = false
      this.pose = "error"
      this.statusText = "Hit a snag"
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
    const itemId = randomUUID()
    const summaryLabel = `${name}(${Object.entries(args)
      .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
      .join(", ")
      .slice(0, 80)})`

    this.pose = poseForTool(name)
    this.statusText = `Running ${name}...`
    this.timeline.push({
      id: itemId,
      timestamp: Date.now(),
      kind: "tool",
      title: name,
      text: summaryLabel,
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
          const settings = this.store.getSettings()
          const obs = await captureScreenObservation({
            includeFullScreenshot: Boolean(settings.visionHelperModel.trim()),
          })
          this.lastObservation = obs
          output = formatObservationForDeepSeek(obs)
          if (settings.visionHelperModel.trim() && obs.screenshotDataUrl) {
            const summary = await this.describeScreenWithVisionHelper(
              obs,
              settings,
              signal
            )
            if (summary) output += `\n\nVisual Summary:\n${summary}`
          }
          break
        }

        case "mouse_click": {
          const x = Number(args.x ?? 0)
          const y = Number(args.y ?? 0)
          const button =
            args.button === "right" || args.button === "middle" ? args.button : "left"
          const clicks = Number(args.clicks ?? 1)
          const label =
            typeof args.label === "string" && args.label.trim()
              ? args.label.trim()
              : `${clicks > 1 ? "Double-clicking" : "Clicking"} (${Math.round(x)}, ${Math.round(y)})`

          this.statusText = label
          this.pushAnnotation(
            {
              id: randomUUID(),
              kind: "ripple",
              x,
              y,
              label,
              color: "#38bdf8",
              expiresAt: Date.now() + 1800,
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
          this.pushAnnotation(
            {
              id: randomUUID(),
              kind: "callout",
              x,
              y,
              text: deltaY < 0 ? "Scrolling up" : "Scrolling down",
              color: "#38bdf8",
              expiresAt: Date.now() + 1500,
            },
            { x, y }
          )
          output = await this.controller.scroll({ x, y, displayW, displayH, deltaY })
          break
        }

        case "type_text": {
          const text = typeof args.text === "string" ? args.text : ""
          this.statusText = `Typing "${text.slice(0, 28)}${text.length > 28 ? "…" : ""}"`
          this.emitOverlay(null)
          output = await this.controller.typeText(text)
          break
        }

        case "press_keys": {
          const combo = typeof args.combo === "string" ? args.combo : ""
          this.statusText = `Pressing ${combo}`
          this.emitOverlay(null)
          output = await this.controller.pressKeys(combo)
          break
        }

        case "open_app": {
          const target = typeof args.target === "string" ? args.target : ""
          this.statusText = `Opening ${target}`
          this.emitOverlay(null)
          output = await this.controller.openAppOrUrl(target)
          break
        }

        case "annotate_screen": {
          const kind = typeof args.kind === "string" ? args.kind : "clear"
          const color =
            typeof args.color === "string" && args.color.trim()
              ? args.color.trim()
              : "#38bdf8"
          const durationMs = Math.max(
            1200,
            Math.min(30_000, Number(args.durationMs ?? 6000))
          )
          const expiresAt = Date.now() + durationMs

          if (kind === "clear") {
            this.clearAnnotations()
            output = "Cleared screen annotations."
          } else if (kind === "box") {
            this.pushAnnotation({
              id: randomUUID(),
              kind: "box",
              x: Number(args.x ?? 100),
              y: Number(args.y ?? 100),
              width: Math.max(24, Number(args.width ?? 160)),
              height: Math.max(24, Number(args.height ?? 60)),
              label: typeof args.label === "string" ? args.label : undefined,
              color,
              expiresAt,
            })
            output = `Highlighted screen box (${args.x}, ${args.y}).`
          } else if (kind === "arrow") {
            this.pushAnnotation({
              id: randomUUID(),
              kind: "arrow",
              fromX: Number(args.fromX ?? 200),
              fromY: Number(args.fromY ?? 200),
              toX: Number(args.toX ?? 400),
              toY: Number(args.toY ?? 300),
              label: typeof args.label === "string" ? args.label : undefined,
              color,
              expiresAt,
            })
            output = `Drew arrow to (${args.toX}, ${args.toY}).`
          } else if (kind === "callout") {
            this.pushAnnotation({
              id: randomUUID(),
              kind: "callout",
              x: Number(args.x ?? 200),
              y: Number(args.y ?? 200),
              text: typeof args.label === "string" ? args.label : "Look here",
              color,
              expiresAt,
            })
            output = `Placed callout at (${args.x}, ${args.y}).`
          }
          break
        }

        case "run_command": {
          const command = typeof args.command === "string" ? args.command : ""
          this.statusText = `Running command...`
          this.emitOverlay(null)
          output = await this.controller.runShellCommand(command)
          break
        }

        case "speak": {
          const text = typeof args.text === "string" ? args.text : ""
          await this.maybeSpeak(text, signal)
          output = `Spoke: "${text}"`
          break
        }

        default:
          output = `Unknown tool: ${name}`
      }

      const item = this.timeline.find((t) => t.id === itemId)
      if (item) {
        item.status = "done"
        item.text = `${summaryLabel}\n→ ${output.slice(0, 260)}`
      }
      this.emitSnapshot()
      return output
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const item = this.timeline.find((t) => t.id === itemId)
      if (item) {
        item.status = "error"
        item.text = `${summaryLabel}\n✕ ${msg}`
      }
      this.emitSnapshot()
      return `Tool error: ${msg}`
    }
  }
}
