import type { SVGProps } from "react"

/** TokenRouter mark — a routing node passing a token between paths. */
const TokenRouterIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    height={64}
    width={64}
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    {...props}
  >
    <circle cx="5" cy="12" r="2.5" />
    <circle cx="19" cy="6" r="2.5" />
    <circle cx="19" cy="18" r="2.5" />
    <path d="M7.5 12h4l5-4.5M11.5 12l5 4.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
export default TokenRouterIcon
