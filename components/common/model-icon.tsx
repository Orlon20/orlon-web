import AnthropicIcon from "@/components/icons/anthropic"
import DeepSeekIcon from "@/components/icons/deepseek"
import GoogleIcon from "@/components/icons/google"
import MistralIcon from "@/components/icons/mistral"
import OpenAIIcon from "@/components/icons/openai"
import { OrlonIcon } from "@/components/icons/orlon"
import XaiIcon from "@/components/icons/xai"
import type { ModelConfig } from "@/lib/models/types"
import { cn } from "@/lib/utils"
import { Cube } from "@phosphor-icons/react"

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
  google: GoogleIcon,
  mistralai: MistralIcon,
  "deepseek-ai": DeepSeekIcon,
  "x-ai": XaiIcon,
}

export function ModelIcon({ model, className }: ModelIconProps) {
  const iconClassName = cn("size-5 shrink-0", className)
  const LocalIcon = model.icon ? LOCAL_ICONS[model.icon] : undefined

  if (LocalIcon) {
    return <LocalIcon className={iconClassName} aria-hidden="true" />
  }

  if (model.iconUrl) {
    return (
      // The logo comes from Orlon's public catalog and is proxied server-side.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={model.iconUrl}
        alt=""
        aria-hidden="true"
        className={cn("size-5 shrink-0 object-contain", className)}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
      />
    )
  }

  return <Cube className={cn(iconClassName, "text-muted-foreground")} />
}
