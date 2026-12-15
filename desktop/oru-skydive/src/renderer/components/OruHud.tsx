import {
  ChevronDown,
  ChevronUp,
  Eye,
  LogIn,
  LogOut,
  Mic,
  MicOff,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import {
  DEEPSEEK_MODEL_PRESETS,
  DEFAULT_SETTINGS,
  type AgentSnapshot,
  type AppSettings,
  type BackendMode,
  type OruAccessory,
  type OruPose,
  type OruTint,
} from "../../shared/types"
import { speechText } from "../../shared/speech"
import { useVoiceRecorder } from "../hooks/useVoiceRecorder"
import { OruSprite } from "./OruSprite"

type DrawerTab = "feed" | "settings"

const QUICK_PROMPTS = [
  "What's on my screen right now?",
  "Highlight the main action button",
  "Open orlon.org in my browser",
]

const ACCESSORIES: Array<{ value: OruAccessory; label: string }> = [
  { value: "none", label: "Classic" },
  { value: "headphones", label: "Headphones" },
  { value: "cap", label: "Cap" },
  { value: "glasses", label: "Glasses" },
  { value: "crown", label: "Crown" },
  { value: "hardhat", label: "Hard hat" },
  { value: "santa", label: "Santa hat" },
]

const TINTS: Array<{ value: OruTint; label: string }> = [
  { value: "sky", label: "Sky" },
  { value: "emerald", label: "Mint" },
  { value: "amber", label: "Amber" },
  { value: "violet", label: "Violet" },
  { value: "rose", label: "Coral" },
  { value: "auto", label: "Silver" },
]

export function OruHud() {
  const [snap, setSnap] = useState<AgentSnapshot | null>(null)
  const [input, setInput] = useState("")
  const [expanded, setExpanded] = useState(false)
  const [tab, setTab] = useState<DrawerTab>("feed")
  const [clickPose, setClickPose] = useState<OruPose | null>(null)
  const [signingIn, setSigningIn] = useState(false)
  const [authNotice, setAuthNotice] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const feedEndRef = useRef<HTMLDivElement>(null)
  const activeAudioRef = useRef<HTMLAudioElement | null>(null)

  const stopSpeechPlayback = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause()
      activeAudioRef.current = null
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
    }
  }, [])

  const submitPrompt = useCallback(
    async (text: string) => {
      const clean = text.trim()
      if (!clean) return
      stopSpeechPlayback()
      setInput("")
      if (!expanded) {
        setExpanded(true)
        setTab("feed")
        void window.oru.setHudExpanded(true)
      }
      await window.oru.sendPrompt(clean)
    },
    [expanded, stopSpeechPlayback]
  )

  const voice = useVoiceRecorder((transcript) => {
    if (transcript.trim()) {
      void submitPrompt(transcript)
    }
  })

  useEffect(() => {
    void window.oru.getSnapshot().then(setSnap)
    const unsubSnap = window.oru.onSnapshot((next) => setSnap(next))
    const unsubFocus = window.oru.onFocusInput(() => {
      inputRef.current?.focus()
    })
    const unsubSpeak = window.oru.onSpeakAudio((payload) => {
      stopSpeechPlayback()
      if (payload.audioBase64) {
        const mime = payload.mimeType || "audio/wav"
        const audio = new Audio(`data:${mime};base64,${payload.audioBase64}`)
        activeAudioRef.current = audio
        void audio.play().catch(() => {
          // Fall back to browser speech synthesis if audio playback fails
          if ("speechSynthesis" in window) {
            const u = new SpeechSynthesisUtterance(speechText(payload.text))
            window.speechSynthesis.speak(u)
          }
        })
      } else if ("speechSynthesis" in window) {
        const clean = speechText(payload.text)
        if (clean) {
          const u = new SpeechSynthesisUtterance(clean)
          window.speechSynthesis.speak(u)
        }
      }
    })
    return () => {
      unsubSnap()
      unsubFocus()
      unsubSpeak()
      stopSpeechPlayback()
    }
  }, [stopSpeechPlayback])

  useEffect(() => {
    if (expanded && tab === "feed") {
      feedEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [snap?.timeline.length, expanded, tab])

  const toggleExpand = (nextTab?: DrawerTab) => {
    if (nextTab && expanded && tab !== nextTab) {
      setTab(nextTab)
      return
    }
    const nextExpanded = nextTab ? !expanded || tab !== nextTab : !expanded
    if (nextTab) setTab(nextTab)
    setExpanded(nextExpanded)
    void window.oru.setHudExpanded(nextExpanded)
  }

  const handleOruTap = () => {
    const pool: OruPose[] = ["wave", "jump", "dance", "jam"]
    const next = pool[Math.floor(Math.random() * pool.length)]
    setClickPose(next)
    setTimeout(() => setClickPose(null), 1500)
  }

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submitPrompt(input)
  }

  const handleInterrupt = () => {
    stopSpeechPlayback()
    void window.oru.interrupt()
  }

  const handleSignIn = async () => {
    setSigningIn(true)
    setAuthNotice("Waiting for Orlon sign-in in your browser...")
    try {
      const res = await window.oru.signInWithOrlon()
      if (res.ok && res.account) {
        setAuthNotice(`Connected as ${res.account.username}!`)
      } else {
        setAuthNotice(res.error || "Sign-in was not completed.")
      }
    } finally {
      setSigningIn(false)
    }
  }

  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    void window.oru.updateSettings({ [key]: value })
  }

  const settings = snap?.settings ?? DEFAULT_SETTINGS
  const activePose: OruPose = voice.recording
    ? "watch"
    : clickPose ?? snap?.pose ?? "idle"

  const statusDotClass = snap?.running
    ? "status-dot live"
    : activePose === "error"
      ? "status-dot error"
      : "status-dot"

  const filteredPresets = DEEPSEEK_MODEL_PRESETS.filter((p) =>
    p.modes.includes(settings.backendMode)
  )

  return (
    <div className="hud-shell">
      {/* Oru perched on top of the Skydive glass dock */}
      <div className="oru-perch">
        <button
          type="button"
          className="oru-sprite-btn"
          title="Tap Oru!"
          onClick={handleOruTap}
        >
          <OruSprite
            pose={activePose}
            accessory={settings.oruAccessory}
            tint={settings.oruTint}
          />
        </button>
        <div className="oru-status-chip">
          <span className={statusDotClass} />
          <span>
            {voice.recording
              ? "Listening to you..."
              : voice.transcribing
                ? "Transcribing voice..."
                : snap?.statusText ?? "Starting Oru..."}
          </span>
        </div>
      </div>

      <div className={`hud-card ${snap?.running ? "live-border" : ""}`}>
        {/* Draggable header bar */}
        <div className="hud-topbar">
          <div className="hud-brand">
            <span>Oru Skydive</span>
            <span className="hud-badge">DeepSeek</span>
            {snap?.account?.username && settings.backendMode === "orlon" && (
              <span style={{ fontSize: 11, color: "#71717a" }}>
                @{snap.account.username}
              </span>
            )}
          </div>

          <div className="hud-top-actions">
            <button
              type="button"
              className="icon-btn"
              title="Snapshot screen"
              onClick={() => void window.oru.capturePreview()}
            >
              <Eye size={14} />
            </button>
            <button
              type="button"
              className={`icon-btn ${settings.voiceReplies ? "active" : ""}`}
              title={settings.voiceReplies ? "Voice replies on" : "Voice replies muted"}
              onClick={() => updateSetting("voiceReplies", !settings.voiceReplies)}
            >
              {settings.voiceReplies ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
            <button
              type="button"
              className={`icon-btn ${expanded && tab === "settings" ? "active" : ""}`}
              title="Orlon & DeepSeek settings"
              onClick={() => toggleExpand("settings")}
            >
              <Settings size={14} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title={expanded ? "Collapse drawer" : "Expand live feed"}
              onClick={() => toggleExpand("feed")}
            >
              {expanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Hide Oru (Ctrl+Shift+O to summon)"
              onClick={() => void window.oru.hideHud()}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Expandable Live Feed / Settings Drawer */}
        {expanded && (
          <div className="hud-drawer">
            {tab === "feed" ? (
              <>
                {!snap?.authenticated && (
                  <div className="auth-card" style={{ marginBottom: 10 }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 12 }}>
                        Connect Orlon DeepSeek
                      </div>
                      <div style={{ fontSize: 11, color: "#a1a1aa" }}>
                        Sign in to Orlon or add a GPU Router key to start piloting.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => setTab("settings")}
                    >
                      Connect
                    </button>
                  </div>
                )}

                {snap?.lastThumbnail && (
                  <div className="screen-preview-strip">
                    <img src={snap.lastThumbnail} alt="Latest desktop screen" />
                    <div className="screen-preview-meta">
                      <strong>Live Screen Context</strong>
                      <span>
                        {snap.capabilities.sessionType.toUpperCase()} • pointer:{" "}
                        {snap.capabilities.pointerTool} • keys:{" "}
                        {snap.capabilities.keyboardTool}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Clear screen overlays"
                      onClick={() => void window.oru.clearAnnotations()}
                    >
                      <Sparkles size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Clear conversation"
                      onClick={() => void window.oru.clearConversation()}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}

                {(!snap || snap.timeline.length === 0) && (
                  <div className="quick-chips">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        className="chip-btn"
                        onClick={() => void submitPrompt(q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}

                <div className="timeline-list">
                  {snap?.timeline.map((item) =>
                    item.kind === "reasoning" ? (
                      <details key={item.id} className="timeline-item reasoning">
                        <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                          {item.title || "DeepSeek reasoning"}
                        </summary>
                        <div style={{ marginTop: 4 }}>{item.text}</div>
                      </details>
                    ) : (
                      <div
                        key={item.id}
                        className={`timeline-item ${item.kind} ${
                          item.status === "error" ? "error" : ""
                        }`}
                      >
                        {item.text}
                      </div>
                    )
                  )}
                  <div ref={feedEndRef} />
                </div>
              </>
            ) : (
              <div className="settings-grid">
                <div className="field-group">
                  <label className="field-label">Backend Mode</label>
                  <select
                    className="field-select"
                    value={settings.backendMode}
                    onChange={(e) => {
                      const mode = e.target.value as BackendMode
                      const defaultModel =
                        mode === "orlon"
                          ? "gpurouter:deepseek/deepseek-v4-flash"
                          : "deepseek/deepseek-v4-flash"
                      void window.oru.updateSettings({
                        backendMode: mode,
                        model: defaultModel,
                      })
                    }}
                  >
                    <option value="orlon">Orlon Account (PKCE Sign-In)</option>
                    <option value="gpurouter">GPU Router API Key (Direct)</option>
                    <option value="martllm">MartLLM API Key (Direct)</option>
                    <option value="custom">Custom OpenAI-Compatible Endpoint</option>
                  </select>
                </div>

                {settings.backendMode === "orlon" ? (
                  <div className="auth-card">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 12 }}>
                        {snap?.account
                          ? `Signed in as ${snap.account.username}`
                          : "Orlon Account"}
                      </div>
                      <div style={{ fontSize: 11, color: "#a1a1aa" }}>
                        {authNotice ||
                          (snap?.account
                            ? `Plan: ${snap.account.plan || "free"} • ${settings.orlonOrigin}`
                            : "Opens orlon.org in your browser for PKCE sign-in.")}
                      </div>
                    </div>
                    {snap?.account ? (
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => void window.oru.signOutOrlon()}
                      >
                        <LogOut size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                        Sign out
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="primary-btn"
                        disabled={signingIn}
                        onClick={() => void handleSignIn()}
                      >
                        <LogIn size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                        {signingIn ? "Waiting..." : "Sign in"}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="field-group">
                    <label className="field-label">Gateway API Key</label>
                    <input
                      type="password"
                      className="field-input"
                      placeholder="Paste GPU Router / MartLLM key..."
                      value={settings.fallbackApiKey}
                      onChange={(e) => updateSetting("fallbackApiKey", e.target.value)}
                    />
                  </div>
                )}

                {settings.backendMode === "orlon" && (
                  <div className="field-group">
                    <label className="field-label">Orlon Origin</label>
                    <input
                      className="field-input"
                      value={settings.orlonOrigin}
                      onChange={(e) => updateSetting("orlonOrigin", e.target.value)}
                    />
                  </div>
                )}

                {settings.backendMode === "custom" && (
                  <div className="field-group">
                    <label className="field-label">Custom Base URL</label>
                    <input
                      className="field-input"
                      value={settings.customBaseUrl}
                      onChange={(e) => updateSetting("customBaseUrl", e.target.value)}
                    />
                  </div>
                )}

                <div className="field-group">
                  <label className="field-label">DeepSeek Model</label>
                  <select
                    className="field-select"
                    value={settings.model}
                    onChange={(e) => updateSetting("model", e.target.value)}
                  >
                    {filteredPresets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label">
                    Optional Vision Helper Model (for visual screen summary)
                  </label>
                  <input
                    className="field-input"
                    placeholder="e.g. gpurouter:google/gemini-2.5-flash-lite (blank = AT-SPI/OCR)"
                    value={settings.visionHelperModel}
                    onChange={(e) => updateSetting("visionHelperModel", e.target.value)}
                  />
                </div>

                <label className="toggle-row">
                  <span>Attach raw screenshot directly to DeepSeek</span>
                  <input
                    type="checkbox"
                    checked={settings.attachScreenshots}
                    onChange={(e) => updateSetting("attachScreenshots", e.target.checked)}
                  />
                </label>

                <label className="toggle-row">
                  <span>Speak Oru replies aloud (Orlon Voice / Local)</span>
                  <input
                    type="checkbox"
                    checked={settings.voiceReplies}
                    onChange={(e) => updateSetting("voiceReplies", e.target.checked)}
                  />
                </label>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field-group">
                    <label className="field-label">Oru Accessory</label>
                    <select
                      className="field-select"
                      value={settings.oruAccessory}
                      onChange={(e) =>
                        updateSetting("oruAccessory", e.target.value as OruAccessory)
                      }
                    >
                      {ACCESSORIES.map((a) => (
                        <option key={a.value} value={a.value}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-group">
                    <label className="field-label">Oru Tint</label>
                    <select
                      className="field-select"
                      value={settings.oruTint}
                      onChange={(e) =>
                        updateSetting("oruTint", e.target.value as OruTint)
                      }
                    >
                      {TINTS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {snap && (
                  <div className="diag-box">
                    <strong>System Control Drivers:</strong> {snap.capabilities.platform} (
                    {snap.capabilities.sessionType}) • Pointer:{" "}
                    <code>{snap.capabilities.pointerTool}</code> • Keys:{" "}
                    <code>{snap.capabilities.keyboardTool}</code> • AT-SPI2:{" "}
                    {snap.capabilities.atspiAvailable ? "yes" : "no"} • OCR:{" "}
                    {snap.capabilities.ocrAvailable ? "yes" : "no"}
                    {snap.capabilities.notes.length > 0 && (
                      <div style={{ marginTop: 4, color: "#fbbf24" }}>
                        {snap.capabilities.notes.join(" ")}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => setTab("feed")}
                  >
                    Back to Live Feed
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => void window.oru.quitApp()}
                  >
                    Quit App
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Skydive Command Composer */}
        <form className="hud-composer" onSubmit={handleFormSubmit}>
          <button
            type="button"
            className={`mic-btn ${voice.recording ? "recording" : ""}`}
            title={voice.recording ? "Stop & send voice" : "Talk to Oru"}
            style={
              voice.recording
                ? { transform: `scale(${1 + voice.level * 0.14})` }
                : undefined
            }
            onClick={voice.toggle}
          >
            {voice.recording ? <MicOff size={16} /> : <Mic size={16} />}
          </button>

          <input
            ref={inputRef}
            className="prompt-input"
            placeholder={
              snap?.running
                ? "Steer Oru mid-task or press Esc to stop..."
                : "Ask Oru to see, highlight, or do something..."
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />

          {snap?.running ? (
            <button
              type="button"
              className="send-btn stop"
              title="Stop Oru immediately (Esc)"
              onClick={handleInterrupt}
            >
              <Square size={13} fill="currentColor" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              className="send-btn"
              disabled={!input.trim() || voice.transcribing}
            >
              <Send size={13} />
              Go
            </button>
          )}
        </form>

        {voice.voiceError && (
          <div
            style={{
              padding: "0 12px 8px",
              fontSize: 11,
              color: "#fda4af",
            }}
          >
            {voice.voiceError}
          </div>
        )}
      </div>
    </div>
  )
}
