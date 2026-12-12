import * as React from "react"
import type { SVGProps } from "react"

/** GPU Router mark — a chip with a router arrow. Matches the `gpu-router`
 *  provider label used in admin analytics (lib/admin/analytics.ts). */
const GpuRouterIcon = (props: SVGProps<SVGSVGElement>) => (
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
    <rect x="2" y="2" width="20" height="20" rx="4" />
    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    <path d="m9 9 3 3 3-3-3-3z" fill="currentColor" stroke="none" />
    <path d="M8.5 12h.01M15.5 12h.01" strokeLinecap="round" />
  </svg>
)
export default GpuRouterIcon
