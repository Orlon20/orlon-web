"use client"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CODE_BUILDS } from "@/lib/code-platform"
import { ChevronDown, Download } from "lucide-react"

/**
 * The compact release action: a dark pill that opens the build list. Used in
 * the /home hero beside Open Orlon; /code uses the split button instead.
 */
export function DownloadCodeDropdown() {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="ease-standard inline-flex h-11 items-center gap-2 rounded-full bg-white/[0.1] px-5 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-sm transition-[background-color,transform] duration-(--duration-hover) outline-none hover:bg-white/[0.16] focus-visible:ring-2 focus-visible:ring-white/50 active:scale-[0.98]"
        >
          <Download aria-hidden className="size-4" strokeWidth={1.8} />
          Download Orlon Code
          <ChevronDown
            aria-hidden
            className="size-3.5 opacity-75 transition-transform duration-(--duration-hover) in-data-[state=open]:rotate-180"
            strokeWidth={2}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="center"
        sideOffset={8}
        className="w-64 rounded-2xl border-white/14 bg-[#141416]/95 p-1.5 text-white shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl"
      >
        {CODE_BUILDS.map((build) => (
          <DropdownMenuItem
            key={build.id}
            asChild
            className="cursor-pointer rounded-xl px-3.5 py-2.5 focus:bg-white/[0.09] focus:text-white"
          >
            <a
              href={build.href}
              download={build.filename}
              className="flex items-center justify-between gap-3"
            >
              <span>
                <span className="block text-[13px] font-medium text-white">
                  {build.label}
                </span>
                <span className="block text-[11px] text-white/60">{build.format}</span>
              </span>
              <Download aria-hidden className="size-3.5 text-white/70" strokeWidth={1.8} />
            </a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
