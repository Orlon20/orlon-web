/**
 * A string of lights hung along the top of the workspace, inside the fixed
 * header so it follows the workspace edge as the sidebar opens and closes. Rendered always and
 * shown only by the Christmas theme's CSS, so switching themes needs no
 * client logic and other themes pay nothing but a hidden element.
 */
const SPAN = 64
const COUNT = 42
const COLORS = ["#ef4b4f", "#f6c453", "#43b26f", "#5fa4e6"]

const wire = Array.from(
  { length: COUNT },
  (_, i) => `Q${i * SPAN + SPAN / 2},15 ${(i + 1) * SPAN},3`
).join(" ")

export function HolidayLights() {
  return (
    <div
      aria-hidden
      className="orlon-holiday-lights pointer-events-none absolute inset-x-0 top-0 -z-10 h-7 overflow-hidden md:rounded-t-2xl"
    >
      <svg
        viewBox={`0 0 ${SPAN * COUNT} 28`}
        preserveAspectRatio="xMinYMin slice"
        className="h-7 w-full"
      >
        <path d={`M0,3 ${wire}`} fill="none" stroke="rgb(74 92 78)" strokeWidth="1.4" />
        {Array.from({ length: COUNT }, (_, i) => {
          const x = i * SPAN + SPAN / 2
          const color = COLORS[i % COLORS.length]
          return (
            <g key={i} transform={`translate(${x} 9)`}>
              <rect x="-2" y="0" width="4" height="3" rx="0.8" fill="rgb(52 64 56)" />
              <ellipse
                className="orlon-holiday-bulb"
                cx="0"
                cy="8.5"
                rx="4"
                ry="5.8"
                fill={color}
                style={{
                  color,
                  animationDelay: `${((i * 7) % 11) * -0.37}s`,
                  animationDuration: `${3.2 + ((i * 5) % 7) * 0.35}s`,
                }}
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}
