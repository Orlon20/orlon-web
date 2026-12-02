/**
 * Orlon Chat as it looks today, drawn in code rather than a screenshot, so it
 * stays sharp at every size and never shows an interface that has since
 * changed. One real exchange: a question, a direct answer with citations, a
 * comparison card and the sources line, in the app's own type and spacing.
 */
import { cn } from "@/lib/utils"
import { ArrowUp, Check, ChevronRight, Plus } from "lucide-react"

const Cite = ({ n }: { n: number }) => (
  <span className="relative -top-px ml-0.5 inline-grid h-4 min-w-4 place-items-center rounded-[4px] bg-white/[0.08] px-1 align-baseline text-[10px] leading-none font-medium text-white/60 tabular-nums">
    {n}
  </span>
)

const ROWS: [string, string, string, "a" | "b"][] = [
  ["Price", "$999", "$799", "b"],
  ["Battery", "18 h", "13 h", "a"],
  ["Weight", "1.24 kg", "1.20 kg", "b"],
]

const SITES = [
  { letter: "a", tint: "bg-[#2b2b2b]" },
  { letter: "v", tint: "bg-[#24324a]" },
  { letter: "w", tint: "bg-[#2f2a24]" },
]

export function ChatPreview({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0b0b0b] text-left shadow-[0_40px_80px_-40px_rgba(0,0,0,0.9)] select-none",
        className
      )}
    >
      {/* Window bar */}
      <div className="flex h-9 items-center gap-1.5 border-b border-white/[0.06] px-4">
        <span className="size-2.5 rounded-full bg-white/[0.12]" />
        <span className="size-2.5 rounded-full bg-white/[0.12]" />
        <span className="size-2.5 rounded-full bg-white/[0.12]" />
      </div>

      <div className="flex flex-col gap-5 px-5 pt-6 pb-5 sm:px-8 sm:pt-8">
        {/* The person's message */}
        <div className="ml-auto max-w-[85%] rounded-2xl bg-white/[0.07] px-4 py-2.5 text-[13.5px] leading-6 text-white/90 sm:text-sm">
          Best laptop for college under $1,000?
        </div>

        {/* Orlon's answer */}
        <div className="flex flex-col gap-3.5">
          <p className="text-[12.5px] text-white/45">Searched 3 sites</p>
          <p className="text-[13.5px] leading-[1.7] text-white/85 sm:text-[15px]">
            <span className="font-medium text-white">Get the MacBook Air M4</span>{" "}
            if you want the longest battery and least hassle
            <Cite n={1} />. If you'd rather save $200, the Zenbook 14 OLED
            has the better screen and is just as light
            <Cite n={2} />.
          </p>

          {/* A comparison card, the way Smart UI shows one */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 sm:p-4">
            <div className="grid grid-cols-[1fr_1fr_1fr] gap-y-2.5 text-[12px] sm:text-[13px]">
              <span />
              <span className="font-medium text-white/85">MacBook Air</span>
              <span className="flex items-center gap-1 font-medium text-white/85">
                Zenbook 14
              </span>
              {ROWS.map(([label, a, b, better]) => (
                <div key={label} className="contents">
                  <span className="text-white/45">{label}</span>
                  <span
                    className={cn(
                      "flex items-center gap-1 tabular-nums",
                      better === "a" ? "font-medium text-white" : "text-white/55"
                    )}
                  >
                    {a}
                    {better === "a" && <Check className="size-3 text-white/70" strokeWidth={2.5} />}
                  </span>
                  <span
                    className={cn(
                      "flex items-center gap-1 tabular-nums",
                      better === "b" ? "font-medium text-white" : "text-white/55"
                    )}
                  >
                    {b}
                    {better === "b" && <Check className="size-3 text-white/70" strokeWidth={2.5} />}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Sources line */}
          <div className="flex items-center gap-2 text-[12px] text-white/45">
            <span className="flex">
              {SITES.map((site, i) => (
                <span
                  key={site.letter}
                  className={cn(
                    "grid size-4 place-items-center rounded-full text-[8px] font-semibold text-white/80 uppercase ring-2 ring-[#0b0b0b]",
                    site.tint,
                    i > 0 && "-ml-1.5"
                  )}
                >
                  {site.letter}
                </span>
              ))}
            </span>
            3 sources
            <ChevronRight className="size-3" strokeWidth={2} />
          </div>
        </div>

        {/* Composer */}
        <div className="mt-1 rounded-2xl border border-white/[0.09] bg-white/[0.03] px-4 pt-3 pb-2.5">
          <p className="text-[13px] text-white/35">Ask anything</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="grid size-7 place-items-center rounded-full border border-white/[0.1] text-white/55">
              <Plus className="size-3.5" strokeWidth={2} />
            </span>
            <span className="grid size-7 place-items-center rounded-full bg-white text-black">
              <ArrowUp className="size-3.5" strokeWidth={2.4} />
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
