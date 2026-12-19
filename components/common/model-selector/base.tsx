"use client"

import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { useKeyShortcut } from "@/app/hooks/use-key-shortcut"
import { useMenuFocusReturn } from "@/app/hooks/use-menu-focus-return"
import { ModelIcon } from "@/components/common/model-icon"
import { ThinkingEffortControl } from "@/components/common/model-selector/thinking-effort"
import { supportsThinkingEffort } from "@/lib/thinking-effort/config"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useModel } from "@/lib/model-store/provider"
import {
  MODEL_LABEL_STORAGE_KEY,
  modelLabelKey,
  modelSelectorLabel,
  parseRememberedModelLabel,
} from "@/lib/model-store/labels"
import { filterAndSortModels, groupModelsByProvider } from "@/lib/model-store/utils"
import type { ModelConfig } from "@/lib/models/types"
import { cleanModelDisplayName } from "@/lib/orlon/provider-label"
import { RETIRED_MODEL_IDS } from "@/lib/models/resolve"
import { shortcutLabel } from "@/lib/shortcuts"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { dismissKeyboard } from "@/lib/viewport"
import {
  BrainIcon,
  CaretDownIcon,
  Check,
  ImageIcon,
  LockIcon,
  MagnifyingGlassIcon,
  WrenchIcon,
  XIcon,
} from "@phosphor-icons/react"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { ProModelDialog } from "./pro-dialog"

type ModelSelectorProps = {
  selectedModelId: string
  setSelectedModelId: (modelId: string) => void
  excludeModelId?: string
  className?: string
  /** Which edge of the button the menu lines up with. "end" when the button
      sits at the right of the composer, so the menu stays on screen. */
  menuAlign?: "start" | "end"
  /** Optional extra control section shown right alongside Thinking effort. */
  extraControl?: React.ReactNode
  /** Chat being displayed, so its last label can be remembered per chat. */
  rememberedChatId?: string | null
  /** True while that chat is loading and its saved model is not known yet. */
  pending?: boolean
}

function ModelCapabilityCues({ model }: { model: ModelConfig }) {
  if (!model.reasoning && !model.vision && !model.tools) return null
  return (
    <span className="text-muted-foreground/55 inline-flex shrink-0 items-center gap-1" aria-hidden>
      {model.reasoning && <BrainIcon className="size-3.5" />}
      {model.vision && <ImageIcon className="size-3.5" />}
      {model.tools && !model.reasoning && <WrenchIcon className="size-3.5" />}
    </span>
  )
}

function restrictedLabel(model: ModelConfig) {
  if (
    model.orlonTier === "plus" ||
    model.orlonTier === "pro"
  ) {
    return `${model.orlonTier.charAt(0).toUpperCase()}${model.orlonTier.slice(1)}`
  }

  if (model.requiresAccount) return "Sign in"
  return "Restricted"
}

function ModelRowContent({
  model,
  isLocked,
  isSelected,
}: {
  model: ModelConfig
  isLocked: boolean
  isSelected: boolean
}) {
  return (
    <>
      <div className="flex min-w-0 items-center gap-3">
        <ModelIcon model={model} />
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm">{cleanModelDisplayName(model.name)}</span>
          {model.promo && (
            <span className="bg-warning/12 text-warning border-warning/25 inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] leading-none font-medium whitespace-nowrap">
              Promotion
            </span>
          )}
          {model.unlimited && (
            <span className="bg-success/12 text-success border-success/25 inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] leading-none font-medium whitespace-nowrap">
              {model.free || model.orlonTier === "free" ? "Free" : "Unlimited"}
            </span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ModelCapabilityCues model={model} />
        {isLocked ? (
          <span className="border-border/60 bg-muted/75 text-muted-foreground inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] leading-none font-medium whitespace-nowrap">
            <LockIcon className="size-2.5 shrink-0" aria-hidden />
            {restrictedLabel(model)}
          </span>
        ) : isSelected ? (
          <Check className="size-4 shrink-0" weight="bold" />
        ) : null}
      </div>
    </>
  )
}

/** Loading placeholder shaped like the model rows, so the menu keeps its size. */
function ModelListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-0.5 px-1 py-1" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="skeleton-in flex items-center gap-3 px-2 py-2.5"
        >
          <span className="bg-foreground/[0.06] size-5 shrink-0 animate-pulse rounded-md motion-reduce:animate-none" />
          <span
            className="bg-foreground/[0.06] h-3.5 animate-pulse rounded-full motion-reduce:animate-none"
            style={{ width: `${52 + ((i * 13) % 30)}%` }}
          />
        </div>
      ))}
    </div>
  )
}

const noopSubscribe = () => () => {}
function readRememberedModel(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function ModelSelector({
  selectedModelId,
  setSelectedModelId,
  excludeModelId,
  className,
  menuAlign = "start",
  extraControl,
  rememberedChatId,
  pending = false,
}: ModelSelectorProps) {
  const {
    models,
    isLoading: isLoadingModels,
    favoriteModels,
    error: modelsError,
    refreshModels,
  } = useModel()
  const { isModelHidden } = useUserPreferences()

  const liveModel = models.find((model) => model.id === selectedModelId)
  const chatStorageKey = rememberedChatId
    ? modelLabelKey(rememberedChatId)
    : null
  // The catalog arrives a moment after the page. The last model shown is
  // remembered (name and icon only), so the button reads the same from the
  // first frame instead of switching from a placeholder to the name. A saved
  // chat also remembers its own label: while that chat is still loading, its
  // selected id is only the default fallback, so never paint that default.
  const globalRememberedRaw = useSyncExternalStore(
    noopSubscribe,
    useCallback(() => readRememberedModel(MODEL_LABEL_STORAGE_KEY), []),
    () => null
  )
  const chatRememberedRaw = useSyncExternalStore(
    noopSubscribe,
    useCallback(
      () => (chatStorageKey ? readRememberedModel(chatStorageKey) : null),
      [chatStorageKey]
    ),
    () => null
  )
  useEffect(() => {
    if (!liveModel || pending) return
    const { id, name, icon, iconUrl } = liveModel
    const payload = JSON.stringify({ id, name, icon, iconUrl })
    try {
      localStorage.setItem(MODEL_LABEL_STORAGE_KEY, payload)
      if (chatStorageKey) localStorage.setItem(chatStorageKey, payload)
    } catch {
      /* not remembered */
    }
  }, [liveModel, pending, chatStorageKey])
  const globalRemembered = useMemo(
    () => parseRememberedModelLabel(globalRememberedRaw, RETIRED_MODEL_IDS),
    [globalRememberedRaw]
  )
  const chatRemembered = useMemo(
    () => parseRememberedModelLabel(chatRememberedRaw, RETIRED_MODEL_IDS),
    [chatRememberedRaw]
  )
  const rememberedForSelection = useMemo(() => {
    if (RETIRED_MODEL_IDS.has(selectedModelId)) return null
    if (chatRemembered?.id === selectedModelId) return chatRemembered
    if (globalRemembered?.id === selectedModelId) return globalRemembered
    return null
  }, [selectedModelId, chatRemembered, globalRemembered])
  const currentModel = liveModel
  const labelModel = modelSelectorLabel({
    pending,
    liveModel,
    rememberedForSelection,
    chatRemembered,
  })
  const selectionLoading = isLoadingModels || pending
  const isMobile = useBreakpoint(768)
  const { triggerProps, onCloseAutoFocus } = useMenuFocusReturn()

  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [isProDialogOpen, setIsProDialogOpen] = useState(false)
  const [selectedProModel, setSelectedProModel] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")

  // Ref for input to maintain focus
  const searchInputRef = useRef<HTMLInputElement>(null)

  useKeyShortcut(
    (e) =>
      (e.key === "p" || e.key === "P") &&
      (e.metaKey || e.ctrlKey) &&
      e.shiftKey,
    () => {
      if (isMobile) {
        setIsDrawerOpen((prev) => !prev)
      } else {
        setIsDropdownOpen((prev) => !prev)
      }
    }
  )

  const renderCatalogError = () => (
    <div className="flex flex-col items-center justify-center gap-2.5 px-5 py-8 text-center">
      <p className="text-muted-foreground text-[13px]">
        Couldn&apos;t load models right now.
      </p>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        onClick={() => refreshModels()}
        className="border border-black/[0.08] bg-black/[0.04] hover:bg-black/[0.07] dark:border-white/[0.11] dark:bg-white/[0.055] dark:hover:bg-white/[0.1] h-8 min-h-11 rounded-full px-4 text-xs font-medium"
      >
        Try again
      </Button>
    </div>
  )

  const renderModelItem = (model: ModelConfig) => {
    const isLocked = !model.accessible

    return (
      <button
        key={model.id}
        type="button"
        aria-pressed={selectedModelId === model.id}
        data-selected={selectedModelId === model.id}
        className={cn(
          "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors duration-(--duration-hover) max-md:min-h-11 pointer-coarse:min-h-11",
          "hover:bg-accent/50 hover:text-accent-foreground",
          "focus-visible:bg-accent/50 focus-visible:text-accent-foreground focus-visible:outline-hidden",
          "active:bg-accent/75",
          "data-[selected=true]:bg-selected",
          "data-[selected=true]:hover:bg-selected",
          "data-[selected=true]:focus-visible:bg-selected",
          "data-[selected=true]:focus-visible:ring-2 focus-visible:ring-ring/60"
        )}
        onClick={() => {
          if (isLocked) {
            // Close the picker first: the upsell dialog must never render
            // under a still-open dropdown or drawer.
            if (isMobile) setIsDrawerOpen(false)
            else setIsDropdownOpen(false)
            setSelectedProModel(model.id)
            setIsProDialogOpen(true)
            return
          }

          setSelectedModelId(model.id)
          if (isMobile) {
            setIsDrawerOpen(false)
          } else {
            setIsDropdownOpen(false)
          }
        }}
      >
        <ModelRowContent
          model={model}
          isLocked={isLocked}
          isSelected={selectedModelId === model.id}
        />
      </button>
    )
  }

  const filteredModels = useMemo(
    () =>
      filterAndSortModels(
        excludeModelId ? models.filter((model) => model.id !== excludeModelId) : models,
        favoriteModels || [],
        searchQuery,
        isModelHidden
      ),
    [models, favoriteModels, searchQuery, isModelHidden, excludeModelId]
  )
  const groupedModels = useMemo(
    () => groupModelsByProvider(filteredModels),
    [filteredModels]
  )

  const trigger = (
    <Button
      variant="ghost"
      data-icon-motion="chevron-down"
      data-icon-target="last"
      className={cn(
        "min-h-11 border border-transparent bg-black/[0.022] text-foreground/85 hover:bg-black/[0.05] hover:text-foreground active:bg-black/[0.075] dark:bg-white/[0.03] dark:hover:bg-white/[0.06] dark:active:bg-white/[0.09] justify-between shadow-none disabled:opacity-100 md:min-h-0 md:h-[34px] pointer-coarse:min-h-11",
        className
      )}
      disabled={selectionLoading}
      aria-busy={selectionLoading}
    >
      <div className="flex min-w-0 items-center gap-2">
        {labelModel ? (
          <>
            <ModelIcon model={labelModel as ModelConfig} />
            <span className="truncate">{cleanModelDisplayName(labelModel.name)}</span>
          </>
        ) : selectionLoading ? (
          <>
            <span
              aria-hidden
              className="skeleton-in flex min-w-0 items-center gap-2"
            >
              <span className="bg-foreground/[0.07] size-5 shrink-0 animate-pulse rounded-md motion-reduce:animate-none" />
              <span className="bg-foreground/[0.07] h-3.5 w-24 max-w-full animate-pulse rounded-full motion-reduce:animate-none" />
            </span>
            <span className="sr-only">Loading models</span>
          </>
        ) : (
          <span>Select model</span>
        )}
      </div>
      <CaretDownIcon className="text-muted-icon size-4" />
    </Button>
  )

  // Handle input change without losing focus
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation()
    setSearchQuery(e.target.value)
  }

  if (isMobile) {
    return (
      <>
        <ProModelDialog
          isOpen={isProDialogOpen}
          setIsOpen={setIsProDialogOpen}
          currentModel={selectedProModel || ""}
          onLeavePicker={() => setIsDrawerOpen(false)}
          onChooseAnother={() => setIsDrawerOpen(true)}
        />
        <Drawer
          open={isDrawerOpen}
          onOpenChange={(open) => {
            if (open) dismissKeyboard()
            setIsDrawerOpen(open)
            if (!open) setSearchQuery("")
          }}
        >
          <DrawerTrigger asChild>{trigger}</DrawerTrigger>
          <DrawerContent className="data-[vaul-drawer-direction=bottom]:max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)]">
            <DrawerHeader className="px-4 pt-1 pb-2.5 text-left">
              <DrawerTitle className="text-[15px] font-medium">
                Choose a model
              </DrawerTitle>
            </DrawerHeader>
            <div className="px-4 pb-1.5">
              <div className="bg-muted/65 focus-within:bg-muted focus-within:ring-ring/40 ease-standard relative h-11 rounded-xl transition-colors duration-(--duration-hover) focus-within:ring-2">
                <MagnifyingGlassIcon className="text-muted-icon absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                <Input
                  ref={searchInputRef}
                  aria-label="Search models"
                  placeholder="Search models"
                  className={cn(
                    "h-full rounded-xl border-0 bg-transparent pl-9 text-base shadow-none focus-visible:ring-0 md:text-sm dark:bg-transparent",
                    searchQuery && "pr-9"
                  )}
                  value={searchQuery}
                  onChange={handleSearchChange}
                  onClick={(e) => e.stopPropagation()}
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={(e) => {
                      e.stopPropagation()
                      setSearchQuery("")
                      searchInputRef.current?.focus()
                    }}
                    className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2"
                  >
                    <XIcon className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>
            </div>
            {models.length > 0 && (supportsThinkingEffort(currentModel) || currentModel?.reasoning) && (
              <ThinkingEffortControl
                model={currentModel}
                className="border-border/50 px-4 pt-2 pb-3"
              />
            )}
            {extraControl && (
              <div className="border-border/50 border-b px-4 pt-2 pb-3">
                {extraControl}
              </div>
            )}
            <div className="flex min-h-0 flex-1 [scrollbar-width:none] flex-col space-y-0 overflow-y-auto px-2.5 pt-1 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [&::-webkit-scrollbar]:hidden">
              {modelsError && models.length > 0 && (
                <div className="border-border/60 bg-muted/50 text-muted-foreground mx-1 mt-1 mb-2 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs" role="status">
                  <span>Some models couldn&apos;t load.</span>
                  <button type="button" onClick={() => refreshModels()} className="hover:text-foreground focus-visible:ring-ring shrink-0 rounded-full px-2 py-1 font-medium outline-none focus-visible:ring-2 min-h-11 pointer-coarse:min-h-11">
                    Try again
                  </button>
                </div>
              )}
              {isLoadingModels ? (
                <>
                  <ModelListSkeleton rows={5} />
                  <span role="status" className="sr-only">
                    Loading models…
                  </span>
                </>
              ) : modelsError && models.length === 0 ? (
                renderCatalogError()
              ) : groupedModels.length > 0 ? (
                groupedModels.map((group) => (
                  <div key={group.provider}>
                    <div className="bg-background/95 text-muted-foreground sticky top-0 z-10 px-3 pt-3 pb-1 text-[11px] font-medium backdrop-blur-sm">
                      {group.provider}
                    </div>
                    {group.models.map((model) => renderModelItem(model))}
                  </div>
                ))
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                  <p className="text-muted-foreground text-sm">
                    {searchQuery ? "No models match your search." : "No models available."}
                  </p>
                  {searchQuery && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSearchQuery("")}
                      className="h-8 min-h-11 rounded-full px-4 text-xs font-medium pointer-coarse:min-h-11"
                    >
                      Clear search
                    </Button>
                  )}
                </div>
              )}
            </div>
          </DrawerContent>
        </Drawer>
      </>
    )
  }

  return (
    <div>
      <ProModelDialog
        isOpen={isProDialogOpen}
        setIsOpen={setIsProDialogOpen}
        currentModel={selectedProModel || ""}
        onLeavePicker={() => setIsDropdownOpen(false)}
        onChooseAnother={() => setIsDropdownOpen(true)}
      />
      <Tooltip>
        <DropdownMenu
          open={isDropdownOpen}
          onOpenChange={(open) => {
            if (open) dismissKeyboard()
            setIsDropdownOpen(open)
            if (!open) setSearchQuery("")
            else if (window.matchMedia("(pointer: fine)").matches) {
              setTimeout(() => searchInputRef.current?.focus(), 0)
            }
          }}
        >
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild {...triggerProps}>
              {trigger}
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>
            Switch model {shortcutLabel(["mod", "shift", "P"])}
          </TooltipContent>
          <DropdownMenuContent
            // Opens above the composer, like chat, but shrinks to the room:
            // capped by both viewport width and available height so short
            // landscape viewports never clip the list or push it off-screen.
            // Radix flips below only as a last resort when there is no room
            // above at all.
            className="flex max-h-[min(420px,calc(100dvh-6rem),var(--radix-dropdown-menu-content-available-height))] min-h-0 w-[308px] max-w-[calc(100vw-1.5rem)] flex-col space-y-0.5 overflow-visible p-0 sm:max-w-[308px]"
            align={menuAlign}
            sideOffset={6}
            collisionPadding={12}
            side="top"
            onCloseAutoFocus={onCloseAutoFocus}
          >
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[calc(1rem-1px)]">
              <div className="border-border/50 dark:border-white/[0.08] shrink-0 border-b px-1.5 py-1.5">
                <div className="bg-muted/45 focus-within:bg-muted/75 focus-within:ring-ring/60 relative rounded-xl transition-colors duration-(--duration-hover) focus-within:ring-2">
                  <MagnifyingGlassIcon className="text-muted-icon absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
                  <Input
                    ref={searchInputRef}
                    aria-label="Search models"
                    placeholder="Search models"
                    className={cn(
                      "h-8.5 rounded-xl border-0 bg-transparent pl-8 text-[13px] shadow-none focus-visible:ring-0 dark:bg-transparent pointer-coarse:min-h-11 pointer-coarse:text-base",
                      searchQuery && "pr-8"
                    )}
                    value={searchQuery}
                    onChange={handleSearchChange}
                    onClick={(e) => e.stopPropagation()}
                    onFocus={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Escape" ||
                        e.key === "ArrowDown" ||
                        e.key === "ArrowUp" ||
                        e.key === "Tab"
                      ) {
                        return
                      }
                      e.stopPropagation()
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onPointerDown={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        setSearchQuery("")
                        searchInputRef.current?.focus()
                      }}
                      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-1 inline-flex size-6.5 -translate-y-1/2 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2"
                    >
                      <XIcon className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
              </div>
              {models.length > 0 && (supportsThinkingEffort(currentModel) || currentModel?.reasoning) && (
                <ThinkingEffortControl model={currentModel} />
              )}
              {extraControl && (
                <div className="border-border/60 border-b px-3 py-2">
                  {extraControl}
                </div>
              )}
              <div className="flex min-h-0 flex-1 [scrollbar-width:none] flex-col space-y-0 overflow-y-auto px-1 pt-0.5 pb-1.5 [&::-webkit-scrollbar]:hidden">
              {modelsError && models.length > 0 && (
                <div className="border-border/60 bg-muted/50 text-muted-foreground mx-2 mt-1 mb-1 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs" role="status">
                  <span>Some models couldn&apos;t load.</span>
                  <button type="button" onClick={() => refreshModels()} className="hover:text-foreground focus-visible:ring-ring shrink-0 rounded-full px-2 py-1 font-medium outline-none focus-visible:ring-2 pointer-coarse:min-h-11">
                    Try again
                  </button>
                </div>
              )}
              {isLoadingModels ? (
                <>
                  <ModelListSkeleton rows={5} />
                  <span role="status" className="sr-only">
                    Loading models…
                  </span>
                </>
              ) : modelsError && models.length === 0 ? (
                renderCatalogError()
              ) : groupedModels.length > 0 ? (
                groupedModels.map((group) => (
                  <DropdownMenuGroup key={group.provider}>
                    <DropdownMenuLabel className="bg-popover/95 text-muted-foreground sticky top-0 z-10 px-3 pt-2 pb-1 text-[11px] font-medium backdrop-blur-sm">
                      {group.provider}
                    </DropdownMenuLabel>
                    {group.models.map((model) => {
                      const isLocked = !model.accessible

                      return (
                        <DropdownMenuItem
                          key={model.id}
                          className={cn(
                            "flex w-full items-center justify-between rounded-xl px-3 py-2 pointer-coarse:min-h-11 [@media(pointer:coarse)]:min-h-11",
                            selectedModelId === model.id && "bg-selected"
                          )}
                          onSelect={() => {
                            if (isLocked) {
                              setIsDropdownOpen(false)
                              setSelectedProModel(model.id)
                              setIsProDialogOpen(true)
                              return
                            }

                            setSelectedModelId(model.id)
                            setIsDropdownOpen(false)
                          }}
                        >
                          <ModelRowContent
                            model={model}
                            isLocked={isLocked}
                            isSelected={selectedModelId === model.id}
                          />
                        </DropdownMenuItem>
                      )
                    })}
                  </DropdownMenuGroup>
                ))
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                  <p className="text-muted-foreground text-sm">
                    {searchQuery ? "No models match your search." : "No models available."}
                  </p>
                  {searchQuery && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSearchQuery("")}
                      className="h-8 min-h-11 rounded-full px-4 text-xs font-medium pointer-coarse:min-h-11"
                    >
                      Clear search
                    </Button>
                  )}
                </div>
              )}
              </div>
            </div>

          </DropdownMenuContent>
        </DropdownMenu>
      </Tooltip>
    </div>
  )
}
