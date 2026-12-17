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
      {state.active && <div className="skydive-edge-frame" />}

      {state.statusText && (
        <div className="skydive-top-pill">
          <span className="skydive-live-dot" />
          <span className="skydive-pill-title">Oru</span>
          <span className="skydive-pill-sep">·</span>
          <span className="skydive-pill-text">{state.statusText}</span>
          <kbd className="skydive-pill-esc">Esc</kbd>
        </div>
      )}

      <svg className="skydive-svg-layer">
        <defs>
          <marker
            id="oru-arrowhead"
            markerWidth="9"
            markerHeight="9"
            refX="7"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0, 9 3.5, 0 7" fill="#f4f4f5" />
          </marker>
        </defs>
        {state.annotations.map((ann) => {
          if (ann.kind !== "arrow") return null
          const color = ann.color || "#f4f4f5"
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
                strokeWidth="2.5"
                strokeLinecap="round"
                markerEnd="url(#oru-arrowhead)"
              />
              {ann.label && (
                <g transform={`translate(${midX}, ${midY - 14})`}>
                  <rect
                    x="-68"
                    y="-12"
                    width="136"
                    height="24"
                    rx="12"
                    fill="#121214"
                    stroke="#2a2a2e"
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill="#f4f4f5"
                    fontSize="12"
                    fontWeight="500"
                  >
                    {ann.label.slice(0, 24)}
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </svg>

      {state.annotations.map((ann) => {
        if (ann.kind === "box") {
          const color = ann.color || "#f4f4f5"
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
              }}
            >
              {ann.label && <div className="skydive-box-label">{ann.label}</div>}
            </div>
          )
        }

        if (ann.kind === "ripple") {
          const color = ann.color || "#f4f4f5"
          return (
            <div
              key={ann.id}
              className="skydive-ripple-wrap"
              style={{ left: `${ann.x}px`, top: `${ann.y}px` }}
            >
              <span className="skydive-ripple-ring" style={{ borderColor: color }} />
              <span className="skydive-ripple-core" style={{ background: color }} />
              {ann.label && <div className="skydive-callout-chip">{ann.label}</div>}
            </div>
          )
        }

        if (ann.kind === "callout") {
          return (
            <div
              key={ann.id}
              className="skydive-callout-pin"
              style={{ left: `${ann.x}px`, top: `${ann.y}px` }}
            >
              <span className="skydive-pin-dot" />
              <span>{ann.text}</span>
            </div>
          )
        }

        return null
      })}
    </div>
  )
}
