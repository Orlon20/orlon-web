import { addUTM } from "@/app/components/chat/utils"
import { ModelIcon } from "@/components/common/model-icon"
import { ModelConfig } from "@/lib/models/types"
import {
  ArrowSquareOutIcon,
  BrainIcon,
  GlobeIcon,
  ImageIcon,
  WrenchIcon,
} from "@phosphor-icons/react"

type SubMenuProps = {
  hoveredModelData: ModelConfig
}

const CAPABILITIES = [
  { key: "vision", label: "Vision", Icon: ImageIcon },
  { key: "tools", label: "Tools", Icon: WrenchIcon },
  { key: "reasoning", label: "Reasoning", Icon: BrainIcon },
  { key: "webSearch", label: "Web search", Icon: GlobeIcon },
] as const

const number = new Intl.NumberFormat("en-US")
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})

function Fact({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[13px] leading-5">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="min-w-0 truncate text-right">{children}</dd>
    </div>
  )
}

export function SubMenu({ hoveredModelData: model }: SubMenuProps) {
  const capabilities = CAPABILITIES.filter(({ key }) => model[key])
  const links = [
    model.apiDocs && { href: model.apiDocs, label: "API docs" },
    model.modelPage && { href: model.modelPage, label: "Model page" },
  ].filter(Boolean) as { href: string; label: string }[]

  return (
    <div className="bg-popover/95 text-popover-foreground border-border-floating shadow-[var(--floating-shadow)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.07),var(--floating-shadow)] w-[252px] rounded-2xl border p-3.5 backdrop-blur-2xl select-none">
      <div className="flex items-center gap-2.5">
        <ModelIcon model={model} />
        <h3 className="truncate text-sm font-medium">{model.name}</h3>
      </div>

      {model.description && (
        <p className="text-muted-foreground mt-1.5 text-[13px] leading-5">
          {model.description}
        </p>
      )}

      {capabilities.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Capabilities">
          {capabilities.map(({ key, label, Icon }) => (
            <li
              key={key}
              className="bg-muted text-foreground/80 flex h-6 items-center gap-1 rounded-md px-2 text-xs"
            >
              <Icon className="text-muted-icon size-3.5" />
              {label}
            </li>
          ))}
        </ul>
      )}

      <dl className="border-border/60 mt-3 flex flex-col gap-1.5 border-t pt-3">
        {model.contextWindow ? (
          <Fact label="Context">
            {number.format(model.contextWindow)} tokens
          </Fact>
        ) : null}
        {model.inputCost !== undefined && (
          <Fact label="Input">{usd.format(model.inputCost)} / 1M tokens</Fact>
        )}
        {model.outputCost !== undefined && (
          <Fact label="Output">{usd.format(model.outputCost)} / 1M tokens</Fact>
        )}
        <Fact label="Provider">{model.provider}</Fact>
        <Fact label="Model ID">
          <span className="text-muted-foreground font-mono text-xs">
            {String(model.id)}
          </span>
        </Fact>
      </dl>

      {links.length > 0 && (
        <div className="mt-3 flex items-center gap-3 text-xs">
          {links.map((link) => (
            <a
              key={link.label}
              href={addUTM(link.href)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-0.5 rounded px-1 transition-colors outline-none focus-visible:ring-[3px]"
            >
              {link.label}
              <ArrowSquareOutIcon className="size-3" />
            </a>
          ))}
        </div>
      )}
    </div>
  )
}
