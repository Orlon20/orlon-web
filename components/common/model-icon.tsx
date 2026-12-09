"use client"

import AnthropicIcon from "@/components/icons/anthropic"
import DeepSeekIcon from "@/components/icons/deepseek"
import GoogleIcon from "@/components/icons/google"
import MetaIcon from "@/components/icons/meta"
import MistralIcon from "@/components/icons/mistral"
import OpenAIIcon from "@/components/icons/openai"
import { OrlonIcon } from "@/components/icons/orlon"
import XaiIcon from "@/components/icons/xai"
import type { ModelConfig } from "@/lib/models/types"
import { cn } from "@/lib/utils"
import { Cube } from "@phosphor-icons/react"
import { useState } from "react"

type ModelIconProps = {
  model: Pick<ModelConfig, "icon" | "iconUrl" | "name">
  className?: string
}

const LOCAL_ICONS: Record<
  string,
  React.ComponentType<React.SVGProps<SVGSVGElement>>
> = {
  orlon: OrlonIcon,
  openai: OpenAIIcon,
  anthropic: AnthropicIcon,
  claude: AnthropicIcon,
  google: GoogleIcon,
  gemini: GoogleIcon,
  meta: MetaIcon,
  "meta-llama": MetaIcon,
  mistral: MistralIcon,
  mistralai: MistralIcon,
  deepseek: DeepSeekIcon,
  "deepseek-ai": DeepSeekIcon,
  "x-ai": XaiIcon,
  xai: XaiIcon,
  grok: XaiIcon,
}

export function ModelIcon({ model, className }: ModelIconProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const iconClassName = cn("size-5 shrink-0", className)
  const iconKey = model.icon?.trim().toLowerCase()
  const LocalIcon = iconKey ? LOCAL_ICONS[iconKey] : undefined

  if (LocalIcon) {
    return <LocalIcon className={iconClassName} aria-hidden="true" />
  }

  if (model.iconUrl && failedUrl !== model.iconUrl) {
    return (
      // The logo comes from Orlon's public catalog and is proxied server-side.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={model.iconUrl}
        alt=""
        aria-hidden="true"
        onError={() => setFailedUrl(model.iconUrl ?? null)}
        className={cn("size-5 shrink-0 rounded-sm object-contain", className)}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
      />
    )
  }

  return <Cube className={cn(iconClassName, "text-muted-foreground")} />
}
