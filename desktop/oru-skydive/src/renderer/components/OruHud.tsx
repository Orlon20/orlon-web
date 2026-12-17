import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mic,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { speechText } from "../../shared/speech"
import {
  DEFAULT_SETTINGS,
  type AgentSnapshot,
  type AppSettings,
  type OruAccessory,
  type OruPose,
  type OruTint,
} from "../../shared/types"
import { useVoiceRecorder } from "../hooks/useVoiceRecorder"
import { ORU_TINT_SWATCHES, OruSprite } from "./OruSprite"

type ViewTab = "chat" | "preferences"

const ACCESSORIES: Array<{ value: OruAccessory; label: string }> = [
  { value: "none", label: "Classic" },
  { value: "headphones", label: "Headphones" },
  { value: "cap", label: "Cap" },
  { value: "glasses", label: "Glasses" },
  { value: "crown", label: "Crown" },
  { value: "hardhat", label: "Hard hat" },
  { value: "santa", label: "Santa" },
]

const TINTS: Array<{ value: OruTint; label: string }> = [
  { value: "auto", label: "Neutral" },
  { value: "sky", label: "Sky" },
  { value: "emerald", label: "Mint" },
  { value: "amber", label: "Amber" },
  { value: "violet", label: "Violet" },
  { value: "rose", label: "Rose" },
]

export function OruHud() {
  const [snap, setSnap] = useState<AgentSnapshot | null>(null)
  const [input, setInput] = useState("")
  const [expanded, setExpanded] = useState(false)
  const [tab, setTab] = useState<ViewTab>("chat")
  const [clickPose, setClickPose] = useState<OruPose | null>(null)
  const [signingIn, setSigningIn] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const threadEndRef = useRef<HTMLDivElement>(null)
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

  const syncWindowMode = useCallback(
    (authenticated: boolean, isExpanded: boolean) => {
      if (!authenticated) {
        void window.oru.setHudMode("signin")
      } else {
        void window.oru.setHudMode(isExpanded ? "expanded" : "compact")
      }
    },
    []
  )

  const submitPrompt = useCallback(
    async (text: string) => {
      const clean = text.trim()
      if (!clean) return
      stopSpeechPlayback()
      setInput("")
      setTab("chat")
      if (!expanded) {
        setExpanded(true)
        void window.oru.setHudMode("expanded")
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
    void window.oru.getSnapshot().then((initial) => {
      setSnap(initial)
      const hasHistory = initial.timeline.length > 0
      setExpanded(hasHistory)
      syncWindowMode(initial.authenticated, hasHistory)
    })

    const unsubSnap = window.oru.onSnapshot((next) => {
      setSnap(next)
      if (!next.authenticated) {
        setExpanded(false)
        setTab("chat")
      }
    })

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
  }, [stopSpeechPlayback, syncWindowMode])

  useEffect(() => {
    if (expanded && tab === "chat") {
      threadEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [snap?.timeline.length, expanded, tab])

  const openPanel = (nextTab: ViewTab) => {
    if (expanded && tab === nextTab) {
      setExpanded(false)
      void window.oru.setHudMode("compact")
      return
    }
    setTab(nextTab)
    if (!expanded) {
      setExpanded(true)
      void window.oru.setHudMode("expanded")
    }
  }

  const handleOruTap = () => {
    if (snap?.running) return
    const pool: OruPose[] = ["wave", "jump", "dance", "jam"]
    const next = pool[Math.floor(Math.random() * pool.length)]
    setClickPose(next)
    setTimeout(() => setClickPose(null), 1300)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submitPrompt(input)
  }

  const handleInterrupt = () => {
    stopSpeechPlayback()
    void window.oru.interrupt()
  }

  const handleSignIn = async () => {
    setSigningIn(true)
    setAuthError(null)
    try {
      const res = await window.oru.signInWithOrlon()
      if (!res.ok) {
        setAuthError(res.error || "Sign-in wasn't completed. Try again.")
      }
    } finally {
      setSigningIn(false)
    }
  }

  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    void window.oru.updateSettings({ [key]: value })
  }

  if (!snap) {
    return <div className="oru-loading-shell" />
  }

  const settings = snap.settings ?? DEFAULT_SETTINGS
  const activePose: OruPose = voice.recording
    ? "watch"
    : clickPose ?? snap.pose ?? "idle"

  // ==================== Signed-Out Onboarding ====================
  if (!snap.authenticated) {
    return (
      <div className="signin-shell">
        <div className="signin-bar">
          <span className="signin-brand">Orlon</span>
          <button
            type="button"
            className="ghost-icon-btn"
            title="Quit Oru"
            onClick={() => void window.oru.quitApp()}
          >
            <X size={15} />
          </button>
        </div>

        <div className="signin-body">
          <div className="signin-mascot">
            <OruSprite
              pose={signingIn ? "think" : "wave"}
              accessory={settings.oruAccessory}
              tint={settings.oruTint}
            />
          </div>
          <h1 className="signin-title">Meet Oru</h1>
          <p className="signin-copy">
            Your desktop companion from Orlon. Sign in to let Oru see your screen and help directly.
          </p>

          <button
            type="button"
            className="orlon-primary-btn"
            disabled={signingIn}
            onClick={() => void handleSignIn()}
          >
            {signingIn ? "Finish sign-in in browser…" : "Continue with Orlon"}
          </button>

          {authError && <p className="signin-error">{authError}</p>}
        </div>
      </div>
    )
  }

  // ==================== Signed-In Compact Bar ====================
  if (!expanded) {
    const canSend = input.trim().length > 0 && !voice.transcribing
    return (
      <div className="compact-shell">
        <form className="compact-bar" onSubmit={handleSubmit}>
          <button
            type="button"
            className="oru-avatar-btn"
            title="Oru"
            onClick={handleOruTap}
          >
            <OruSprite
              pose={activePose}
              accessory={settings.oruAccessory}
              tint={settings.oruTint}
            />
          </button>

          <input
            ref={inputRef}
            className="bar-input"
            placeholder={
              voice.recording
                ? "Listening…"
                : voice.transcribing
                  ? "Transcribing…"
                  : snap.running && snap.statusText
                    ? `${snap.statusText}…`
                    : "Ask Oru anything…"
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoFocus
          />

          <div className="bar-controls">
            <button
              type="button"
              className={`circle-btn ${voice.recording ? "recording" : ""}`}
              title={voice.recording ? "Stop listening" : "Voice input"}
              onClick={voice.toggle}
            >
              <Mic size={16} />
            </button>

            {snap.running ? (
              <button
                type="button"
                className="send-circle-btn ready"
                title="Stop (Esc)"
                onClick={handleInterrupt}
              >
                <Square size={12} fill="currentColor" />
              </button>
            ) : (
              <button
                type="submit"
                className={`send-circle-btn ${canSend ? "ready" : ""}`}
                disabled={!canSend}
                title="Send"
              >
                <ArrowUp size={16} strokeWidth={2.2} />
              </button>
            )}

            <button
              type="button"
              className="ghost-icon-btn"
              title="Open conversation"
              onClick={() => openPanel("chat")}
            >
              <ChevronUp size={16} />
            </button>

            <button
              type="button"
              className="ghost-icon-btn"
              title="Preferences"
              onClick={() => openPanel("preferences")}
            >
              <SlidersHorizontal size={14} />
            </button>
          </div>
        </form>
      </div>
    )
  }

  // ==================== Signed-In Expanded Workspace ====================
  const canSend = input.trim().length > 0 && !voice.transcribing

  return (
    <div className="expanded-shell">
      <header className="expanded-header">
        <div className="header-left">
          <button
            type="button"
            className="oru-header-btn"
            title="Oru"
            onClick={handleOruTap}
          >
            <OruSprite
              pose={activePose}
              accessory={settings.oruAccessory}
              tint={settings.oruTint}
            />
          </button>
          <span className="header-title">Oru</span>
          {snap.running && snap.statusText ? (
            <span className="header-meta">{snap.statusText}</span>
          ) : snap.account?.username ? (
            <span className="header-meta">@{snap.account.username}</span>
          ) : null}
        </div>

        <div className="header-actions">
          {tab === "chat" && snap.timeline.length > 0 && (
            <button
              type="button"
              className="ghost-icon-btn"
              title="New conversation"
              onClick={() => void window.oru.clearConversation()}
            >
              <RotateCcw size={14} />
            </button>
          )}
          <button
            type="button"
            className="ghost-icon-btn"
            title={settings.voiceReplies ? "Mute voice replies" : "Enable voice replies"}
            onClick={() => updateSetting("voiceReplies", !settings.voiceReplies)}
          >
            {settings.voiceReplies ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>
          <button
            type="button"
            className={`ghost-icon-btn ${tab === "preferences" ? "active" : ""}`}
            title="Preferences"
            onClick={() => setTab(tab === "preferences" ? "chat" : "preferences")}
          >
            <SlidersHorizontal size={14} />
          </button>
          <button
            type="button"
            className="ghost-icon-btn"
            title="Compact bar"
            onClick={() => {
              setExpanded(false)
              setTab("chat")
              void window.oru.setHudMode("compact")
            }}
          >
            <ChevronDown size={16} />
          </button>
          <button
            type="button"
            className="ghost-icon-btn"
            title="Hide (Ctrl+Shift+O to summon)"
            onClick={() => void window.oru.hideHud()}
          >
            <X size={15} />
          </button>
        </div>
      </header>

      <main className="expanded-body">
        {tab === "chat" ? (
          snap.timeline.length === 0 ? (
            <div className="empty-state">
              <div className="empty-mascot">
                <OruSprite
                  pose={activePose}
                  accessory={settings.oruAccessory}
                  tint={settings.oruTint}
                />
              </div>
              <p className="empty-heading">How can I help on your screen?</p>
              <p className="empty-sub">
                Ask a question, have Oru highlight something, or let Oru handle a task.
              </p>
            </div>
          ) : (
            <div className="thread">
              {snap.timeline.map((item) => {
                if (item.kind === "action") {
                  return (
                    <div
                      key={item.id}
                      className={`action-row ${item.status === "error" ? "error" : ""}`}
                    >
                      {item.status === "running" ? (
                        <Loader2 size={12} className="spin" />
                      ) : (
                        <Check size={12} />
                      )}
                      <span>{item.text}</span>
                    </div>
                  )
                }
                return (
                  <div key={item.id} className={`msg msg-${item.kind}`}>
                    {item.text}
                  </div>
                )
              })}
              <div ref={threadEndRef} />
            </div>
          )
        ) : (
          <div className="prefs-panel">
            <div className="prefs-section">
              <div className="prefs-row">
                <div>
                  <div className="prefs-label">Orlon Account</div>
                  <div className="prefs-desc">
                    Signed in as @{snap.account?.username ?? "user"}
                    {snap.account?.plan ? ` · ${snap.account.plan}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  className="subtle-btn"
                  onClick={() => void window.oru.signOutOrlon()}
                >
                  Sign out
                </button>
              </div>
            </div>

            <div className="prefs-section">
              <label className="prefs-row clickable">
                <div>
                  <div className="prefs-label">Spoken replies</div>
                  <div className="prefs-desc">Read Oru's answers out loud</div>
                </div>
                <input
                  type="checkbox"
                  className="orlon-switch"
                  checked={settings.voiceReplies}
                  onChange={(e) => updateSetting("voiceReplies", e.target.checked)}
                />
              </label>
            </div>

            <div className="prefs-section">
              <div className="prefs-label" style={{ marginBottom: 8 }}>
                Oru appearance
              </div>
              <div className="pill-grid">
                {ACCESSORIES.map((acc) => (
                  <button
                    key={acc.value}
                    type="button"
                    className={`option-pill ${
                      settings.oruAccessory === acc.value ? "selected" : ""
                    }`}
                    onClick={() => updateSetting("oruAccessory", acc.value)}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>

              <div className="swatch-row">
                {TINTS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    className={`swatch-btn ${settings.oruTint === t.value ? "selected" : ""}`}
                    title={t.label}
                    onClick={() => updateSetting("oruTint", t.value)}
                  >
                    <span
                      className="swatch-dot"
                      style={{ background: ORU_TINT_SWATCHES[t.value] }}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="prefs-footer">
              <span className="prefs-hint">
                Press <kbd>Ctrl+Shift+O</kbd> anywhere · <kbd>Esc</kbd> to stop
              </span>
              <button
                type="button"
                className="subtle-btn danger"
                onClick={() => void window.oru.quitApp()}
              >
                Quit Oru
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="expanded-footer">
        {voice.voiceError && <div className="voice-error-bar">{voice.voiceError}</div>}
        <form className="composer-pill" onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            className="bar-input"
            placeholder={
              voice.recording
                ? "Listening…"
                : snap.running
                  ? "Steer Oru or press Esc to stop…"
                  : "Message Oru…"
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button
            type="button"
            className={`circle-btn ${voice.recording ? "recording" : ""}`}
            title={voice.recording ? "Stop listening" : "Voice input"}
            onClick={voice.toggle}
          >
            <Mic size={16} />
          </button>
          {snap.running ? (
            <button
              type="button"
              className="send-circle-btn ready"
              title="Stop (Esc)"
              onClick={handleInterrupt}
            >
              <Square size={12} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              className={`send-circle-btn ${canSend ? "ready" : ""}`}
              disabled={!canSend}
              title="Send"
            >
              <ArrowUp size={16} strokeWidth={2.2} />
            </button>
          )}
        </form>
      </footer>
    </div>
  )
}
