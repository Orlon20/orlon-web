import { APP_DOMAIN } from "@/lib/config"

type FeatureUnavailableProps = {
  title: string
  description: string
  /** Optional path on the production site where the feature already works. */
  productionPath?: string
}

/**
 * Honest placeholder for destinations whose backend integration is not wired
 * into this frontend yet. It never simulates content.
 */
export function FeatureUnavailable({
  title,
  description,
  productionPath,
}: FeatureUnavailableProps) {
  return (
    <div className="flex h-full min-h-full flex-col items-center justify-center px-6 text-center">
      <h1 className="text-[24px] leading-9 font-medium tracking-tight md:text-[28px]">
        {title}
      </h1>
      <p className="text-muted-foreground mt-2 max-w-sm text-sm leading-6 text-balance">
        {description}
      </p>
      {productionPath !== undefined && (
        <a
          href={`${APP_DOMAIN}${productionPath}`}
          target="_blank"
          rel="noopener noreferrer"
          className="border-input hover:bg-accent focus-visible:ring-ring mt-6 inline-flex h-9 items-center rounded-full border px-4 text-sm transition-colors outline-none focus-visible:ring-[3px]"
        >
          Open on orlon.org
        </a>
      )}
    </div>
  )
}
