import { useEffect, useState } from "react"
import type { OverlayState } from "../../shared/types"

const EMPTY_STATE: OverlayState = {
  active: false,
  statusText: "",
  annotations: [],
  cursorTarget: null,
}

export function SkydiveOverlay() {
  const [state, setState] = useState<OverlayState>(EMPTY_STATE)

  useEffect(() => {
    const unsub = window.oru.onOverlayState((next) => {
      setState(next)
    })
    return unsub
  }, [])

  if (!state.active && state.annotations.length === 0) {
    return null
  }

  return (
    <div className="skydive-overlay-root">
      {/* Subtle glowing perimeter while Oru is actively piloting the desktop */}
      {state.active && <div className="skydive-edge-glow" />}

      {/* Live top-center status pill */}
      {state.statusText && (
        <div className="skydive-top-pill">
          <span className="skydive-live-dot" />
          <span className="skydive-pill-title">Oru Skydive</span>
          <span className="skydive-pill-sep">•</span>
          <span className="skydive-pill-text">{state.statusText}</span>
          <span className="skydive-pill-esc">Esc to stop</span>
        </div>
      )}

      {/* Vector layer for arrows */}
      <svg className="skydive-svg-layer">
        <defs>
          <marker
            id="oru-arrowhead"
            markerWidth="10"
            markerHeight="10"
            refX="8"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0, 10 3.5, 0 7" fill="#38bdf8" />
          </marker>
        </defs>
        {state.annotations.map((ann) => {
          if (ann.kind !== "arrow") return null
          const color = ann.color || "#38bdf8"
          const midX = (ann.fromX + ann.toX) / 2
          const midY = (ann.fromY + ann.toY) / 2
          return (
            <g key={ann.id}>
              <line
                x1={ann.fromX}
                y1={ann.fromY}
                x2={ann.toX}
                y2={ann.toY}
                stroke={color}
                strokeWidth="3.5"
                strokeLinecap="round"
                markerEnd="url(#oru-arrowhead)"
                filter="drop-shadow(0 0 8px rgba(56,189,248,0.8))"
              />
              {ann.label && (
                <g transform={`translate(${midX}, ${midY - 14})`}>
                  <rect
                    x="-70"
                    y="-12"
                    width="140"
                    height="24"
                    rx="12"
                    fill="rgba(9, 9, 11, 0.88)"
                    stroke={color}
                    strokeWidth="1.2"
                  />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill="#f4f4f5"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {ann.label.slice(0, 24)}
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </svg>

      {/* DOM layer for boxes, click ripples, and callouts */}
      {state.annotations.map((ann) => {
        if (ann.kind === "box") {
          const color = ann.color || "#38bdf8"
          return (
            <div
              key={ann.id}
              className="skydive-box"
              style={{
                left: `${ann.x}px`,
                top: `${ann.y}px`,
                width: `${ann.width}px`,
                height: `${ann.height}px`,
                borderColor: color,
                boxShadow: `0 0 0 1px ${color}40, 0 0 24px ${color}55, inset 0 0 18px ${color}20`,
              }}
            >
              {ann.label && (
                <div
                  className="skydive-box-label"
                  style={{ background: color }}
                >
                  {ann.label}
                </div>
              )}
            </div>
          )
        }

        if (ann.kind === "ripple") {
          const color = ann.color || "#38bdf8"
          return (
            <div
              key={ann.id}
              className="skydive-ripple-wrap"
              style={{ left: `${ann.x}px`, top: `${ann.y}px` }}
            >
              <span
                className="skydive-ripple-ring"
                style={{ borderColor: color }}
              />
              <span
                className="skydive-ripple-core"
                style={{ background: color }}
              />
              {ann.label && (
                <div className="skydive-callout-chip" style={{ borderColor: `${color}80` }}>
                  {ann.label}
                </div>
              )}
            </div>
          )
        }

        if (ann.kind === "callout") {
          const color = ann.color || "#38bdf8"
          return (
            <div
              key={ann.id}
              className="skydive-callout-pin"
              style={{
                left: `${ann.x}px`,
                top: `${ann.y}px`,
                borderColor: color,
              }}
            >
              <span className="skydive-pin-dot" style={{ background: color }} />
              <span>{ann.text}</span>
            </div>
          )
        }

        return null
      })}
    </div>
  )
}
