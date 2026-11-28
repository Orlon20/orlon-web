"use client"

import { CompassIcon } from "@/app/components/layout/sidebar/nav-icons"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { EASE_STANDARD } from "@/lib/motion"
import {
  discoverApi,
  EMPTY_PREFS,
  type Category,
  type DiscoverPrefs,
} from "@/lib/orlon/discover"
import { cn } from "@/lib/utils"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Loader2, Plus, X } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useId, useState } from "react"

const LIMITS = { interests: 12, skills: 15, goals: 300, categories: 8 } as const

// The form reads like settings: related fields share a card.
const SECTIONS = [
  { title: "About you", keys: ["topics"] },
  { title: "What to show", keys: ["cats", "level", "edu"] },
  { title: "Where and pay", keys: ["where", "pay"] },
  { title: "Eligibility", keys: ["age"] },
]

/* ---------- Small controls ---------- */

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint && (
          <p className="text-muted-foreground text-xs leading-5">{hint}</p>
        )}
      </div>
      {children}
    </div>
  )
}

/** A labeled control inside a section; the visible label survives typing. */
function SubField({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div>
        <p className="text-xs font-medium">{label}</p>
        {hint && (
          <p className="text-muted-foreground mt-0.5 text-[11px] leading-4">
            {hint}
          </p>
        )}
      </div>
      {children}
    </div>
  )
}

/** Free-text tags: Enter or comma adds one, Backspace on empty removes. */
function TagInput({
  value,
  onChange,
  max,
  placeholder,
  label,
}: {
  value: string[]
  onChange: (next: string[]) => void
  max: number
  placeholder: string
  label: string
}) {
  const [text, setText] = useState("")
  // Adds one or several (comma-separated) tags in a single update, so a
  // pasted list never loses all but the last.
  const add = (raw: string) => {
    const next = [...value]
    for (const part of raw.split(",")) {
      const tag = part.replace(/[<>]/g, "").trim().slice(0, 40)
      if (!tag || next.length >= max) continue
      if (next.some((v) => v.toLowerCase() === tag.toLowerCase())) continue
      next.push(tag)
    }
    if (next.length !== value.length) onChange(next)
  }
  return (
    <div className="bg-card border-input focus-within:border-ring/60 flex min-h-11 flex-wrap items-center gap-1.5 rounded-2xl border px-2 py-1.5 transition-colors duration-(--duration-hover)">
      <AnimatePresence initial={false}>
        {value.map((tag) => (
          <motion.span
            key={tag}
            layout
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.16, ease: EASE_STANDARD }}
            className="bg-selected inline-flex h-7 items-center gap-1 rounded-full pr-1 pl-2.5 text-[13px]"
          >
            {tag}
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              onClick={() => onChange(value.filter((v) => v !== tag))}
              className="text-muted-foreground hover:text-foreground hover:bg-accent grid size-5 place-items-center rounded-full transition-colors"
            >
              <X className="size-3" strokeWidth={2.2} />
            </button>
          </motion.span>
        ))}
      </AnimatePresence>
      {value.length < max && (
        <input
          value={text}
          aria-label={label}
          placeholder={value.length ? "Add another" : placeholder}
          enterKeyHint="done"
          onChange={(e) => {
            const v = e.target.value
            if (v.includes(",")) {
              add(v)
              setText("")
            } else setText(v)
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              add(text)
              setText("")
            } else if (e.key === "Backspace" && !text && value.length) {
              onChange(value.slice(0, -1))
            }
          }}
          onBlur={() => {
            add(text)
            setText("")
          }}
          className="placeholder:text-muted-foreground h-8 min-w-28 flex-1 bg-transparent px-1.5 text-base outline-none md:text-sm"
        />
      )}
    </div>
  )
}

/** One choice from a few, as pills; "Any" clears it. */
function Pills<T extends string>({
  value,
  options,
  onChange,
  label,
  anyLabel = "Any",
}: {
  value: T | null
  options: { value: T; label: string }[]
  onChange: (v: T | null) => void
  label: string
  anyLabel?: string | null
}) {
  const id = useId()
  const all = [
    ...(anyLabel ? [{ value: null as T | null, label: anyLabel }] : []),
    ...options,
  ]
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex flex-wrap gap-1.5"
    >
      {all.map((o) => {
        const on = value === o.value
        return (
          <button
            key={o.label}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "ease-standard focus-visible:ring-ring relative isolate h-9 rounded-full px-3.5 text-sm transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]",
              on
                ? "text-background"
                : "border-input text-foreground/85 hover:bg-accent border"
            )}
          >
            {on && (
              <motion.span
                layoutId={`pill-${id}`}
                aria-hidden
                className="bg-foreground absolute inset-0 -z-10 rounded-full"
                transition={{ type: "spring", stiffness: 520, damping: 40 }}
              />
            )}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/* ---------- The form ---------- */

function TuneForm({
  initial,
  categories,
  onDone,
}: {
  initial: DiscoverPrefs
  categories: Category[]
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [p, setP] = useState<DiscoverPrefs>(initial)
  const [saving, setSaving] = useState<"save" | "clear" | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const set = <K extends keyof DiscoverPrefs>(
    key: K,
    value: DiscoverPrefs[K]
  ) => setP((prev) => ({ ...prev, [key]: value }))
  const dirty = JSON.stringify(p) !== JSON.stringify(initial)

  const refresh = async (prefs: DiscoverPrefs) => {
    queryClient.setQueryData(["discover-prefs"], prefs)
    await queryClient.invalidateQueries({ queryKey: ["discover-home"] })
    await queryClient.invalidateQueries({ queryKey: ["discover-search"] })
  }

  const save = async () => {
    if (saving) return
    setSaving("save")
    try {
      const saved = await discoverApi.savePreferences({
        ...p,
        goals: p.goals.trim().slice(0, LIMITS.goals),
        region: p.region?.trim() || null,
      })
      await refresh(saved)
      toast({
        title: saved.paused
          ? "Personalisation paused"
          : "Discover is tuned to you",
        status: "success",
      })
      onDone()
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : "Couldn't save that.",
        status: "error",
      })
    } finally {
      setSaving(null)
    }
  }

  const clear = async () => {
    if (saving) return
    setSaving("clear")
    try {
      const cleared = await discoverApi.clearPreferences()
      await refresh(cleared)
      setP(cleared)
      setConfirmClear(false)
      toast({ title: "Your Discover profile was cleared", status: "success" })
      onDone()
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : "Couldn't clear that.",
        status: "error",
      })
    } finally {
      setSaving(null)
    }
  }

  const toggleCategory = (id: string) =>
    set(
      "categories",
      p.categories.includes(id)
        ? p.categories.filter((c) => c !== id)
        : p.categories.length < LIMITS.categories
          ? [...p.categories, id]
          : p.categories
    )

  const blocks: React.ReactNode[] = [
    <Field
      key="topics"
      label="What you're into"
      hint="Recommendations match at least one of these."
    >
      <SubField label="Interests">
        <TagInput
          label="Interests"
          value={p.interests}
          onChange={(v) => set("interests", v)}
          max={LIMITS.interests}
          placeholder="Climate, design, AI…"
        />
      </SubField>
      <SubField label="Skills">
        <TagInput
          label="Skills"
          value={p.skills}
          onChange={(v) => set("skills", v)}
          max={LIMITS.skills}
          placeholder="Python, writing, Figma…"
        />
      </SubField>
      <SubField label="Goal">
        <div className="flex flex-col gap-1">
          <textarea
            value={p.goals}
            maxLength={LIMITS.goals}
            onChange={(e) => set("goals", e.target.value)}
            rows={3}
            aria-label="Goal"
            placeholder="A paid summer internship in design"
            className="bg-card border-input focus:border-ring/60 placeholder:text-muted-foreground [field-sizing:content] max-h-40 min-h-[5.25rem] w-full resize-none rounded-2xl border px-3.5 py-2.5 text-base leading-6 transition-colors outline-none md:text-sm"
          />
          <span
            className={cn(
              "self-end px-1 text-[11px] tabular-nums transition-colors",
              p.goals.length > LIMITS.goals * 0.9
                ? "text-foreground"
                : "text-muted-foreground/70"
            )}
          >
            {p.goals.length}/{LIMITS.goals}
          </span>
        </div>
      </SubField>
    </Field>,
    categories.length > 0 && (
      <Field
        key="cats"
        label="Categories"
        hint={`Pick up to ${LIMITS.categories}, or leave empty for all.`}
      >
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => {
            const on = p.categories.includes(c.id)
            return (
              <motion.button
                key={c.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                aria-pressed={on}
                onClick={() => toggleCategory(c.id)}
                className={cn(
                  "ease-standard focus-visible:ring-ring h-9 rounded-full px-3.5 text-sm transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]",
                  on
                    ? "bg-foreground text-background"
                    : "border-input text-foreground/85 hover:bg-accent border"
                )}
              >
                {c.label}
              </motion.button>
            )
          })}
        </div>
      </Field>
    ),
    <Field key="level" label="Experience">
      <Pills
        label="Experience"
        value={p.experience}
        onChange={(v) => set("experience", v)}
        options={[
          { value: "beginner", label: "Beginner" },
          { value: "intermediate", label: "Intermediate" },
          { value: "advanced", label: "Advanced" },
        ]}
      />
    </Field>,
    <Field key="edu" label="Education">
      <Pills
        label="Education"
        value={p.education}
        onChange={(v) => set("education", v)}
        options={[
          { value: "high-school", label: "High school" },
          { value: "undergraduate", label: "University" },
          { value: "graduate", label: "Graduate" },
          { value: "not-student", label: "Not a student" },
        ]}
      />
    </Field>,
    <Field key="where" label="Where">
      <Pills
        label="Work setting"
        value={p.remote}
        onChange={(v) => set("remote", v)}
        options={[
          { value: "remote", label: "Remote" },
          { value: "hybrid", label: "Hybrid" },
          { value: "onsite", label: "On-site" },
        ]}
      />
      <SubField label="Region" hint="Used to prioritise nearby opportunities.">
        <input
          value={p.region ?? ""}
          maxLength={60}
          onChange={(e) => set("region", e.target.value || null)}
          aria-label="Region"
          placeholder="Country, state or city (optional)"
          className="bg-card border-input focus:border-ring/60 placeholder:text-muted-foreground h-11 rounded-2xl border px-3.5 text-base transition-colors outline-none md:text-sm"
        />
      </SubField>
    </Field>,
    <Field
      key="pay"
      label="Money"
      hint="Listings that state a lower amount are left out."
    >
      <div className="bg-card border-input focus-within:border-ring/60 flex h-11 items-center gap-2 rounded-2xl border px-3.5 transition-colors">
        <span className="text-muted-foreground text-sm">Minimum</span>
        <input
          inputMode="numeric"
          value={p.minPay ?? ""}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/[^\d]/g, ""))
            set("minPay", n > 0 ? Math.min(n, 10_000_000) : null)
          }}
          aria-label="Minimum pay"
          placeholder="Any"
          className="min-w-0 flex-1 bg-transparent text-right text-base tabular-nums outline-none md:text-sm"
        />
      </div>
      <label className="hover:bg-accent/40 -mx-1 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-1 py-1.5">
        <span className="text-sm">Free to join only</span>
        <Switch
          checked={p.cost === "free"}
          onCheckedChange={(on) => set("cost", on ? "free" : null)}
        />
      </label>
    </Field>,
    <Field
      key="age"
      label="Age"
      hint="Only used to check eligibility rules, like 18+ events."
    >
      <Pills
        label="Age"
        value={p.ageBand}
        onChange={(v) => set("ageBand", v)}
        anyLabel="Prefer not to say"
        options={[
          { value: "minor", label: "Under 18" },
          { value: "adult", label: "18 or older" },
        ]}
      />
    </Field>,
  ].filter(Boolean)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] overflow-y-auto px-5 pt-1 pb-6 md:px-6">
        <div className="flex flex-col gap-4">
          {SECTIONS.map((section, i) => {
            const items = blocks.filter(
              (b) =>
                b &&
                typeof b === "object" &&
                "key" in b &&
                section.keys.includes(String(b.key))
            )
            if (!items.length) return null
            return (
              <motion.section
                key={section.title}
                aria-label={section.title}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.26,
                  ease: EASE_STANDARD,
                  delay: 0.04 + i * 0.05,
                }}
                className="flex flex-col gap-2"
              >
                <h3 className="text-muted-foreground px-1 text-[13px] font-medium">
                  {section.title}
                </h3>
                <div className="bg-muted/30 border-border/50 flex flex-col gap-4 rounded-2xl border p-3.5">
                  {items}
                </div>
              </motion.section>
            )
          })}
          <div className="border-border/60 flex flex-col gap-1 border-t pt-4">
            <label className="hover:bg-accent/40 -mx-1 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-1 py-1.5">
              <span>
                <span className="block text-sm">Pause personalisation</span>
                <span className="text-muted-foreground block text-xs">
                  Shows the general mix. Nothing is erased.
                </span>
              </span>
              <Switch
                checked={p.paused}
                onCheckedChange={(on) => set("paused", on)}
              />
            </label>
            <AnimatePresence initial={false} mode="wait">
              {confirmClear ? (
                <motion.div
                  key="confirm"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center justify-between gap-3 py-1.5"
                >
                  <span className="text-sm">
                    Clear your whole Discover profile?
                  </span>
                  <span className="flex gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full"
                      onClick={() => setConfirmClear(false)}
                    >
                      Keep
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="min-w-16 rounded-full"
                      onClick={clear}
                      disabled={saving !== null}
                    >
                      {saving === "clear" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        "Clear"
                      )}
                    </Button>
                  </span>
                </motion.div>
              ) : (
                <motion.button
                  key="clear"
                  type="button"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setConfirmClear(true)}
                  className="text-muted-foreground hover:text-destructive self-start py-1.5 text-sm transition-colors"
                >
                  Clear everything
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <div className="border-border/60 bg-popover flex items-center justify-between gap-2 border-t px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:px-6">
        <Button
          variant="ghost"
          className="rounded-full max-md:h-11 max-md:px-5"
          onClick={onDone}
          disabled={saving !== null}
        >
          Cancel
        </Button>
        {dirty ? (
          <Button
            className="min-w-28 rounded-full max-md:h-11 max-md:flex-1 max-md:text-[15px]"
            onClick={save}
            disabled={saving !== null}
          >
            {saving === "save" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <>
                <Check className="size-4" strokeWidth={2} />
                Save
              </>
            )}
          </Button>
        ) : (
          <span
            aria-live="polite"
            className="text-muted-foreground inline-flex h-9 items-center gap-1.5 px-2 text-sm"
          >
            <Check className="size-4" strokeWidth={2} />
            Saved
          </span>
        )}
      </div>
    </div>
  )
}

/** Loads the saved profile, then shows the form in a sheet or dialog. */
export function TuneDiscover({
  open,
  onOpenChange,
  categories,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: Category[]
}) {
  const isMobile = useBreakpoint(768)
  const prefs = useQuery({
    queryKey: ["discover-prefs"],
    queryFn: discoverApi.preferences,
    enabled: open,
    staleTime: 60_000,
    retry: false,
  })

  const header = (
    <div className="flex items-start gap-3 px-5 pt-3 pb-4 md:px-6 md:pt-6">
      <div className="bg-accent text-foreground grid size-9 shrink-0 place-items-center rounded-full">
        <CompassIcon className="size-[18px]" strokeWidth={1.8} />
      </div>
      <div className="min-w-0 flex-1">
        {isMobile ? (
          <>
            <DrawerTitle className="text-lg leading-6 font-semibold tracking-tight">
              Tune Discover
            </DrawerTitle>
            <DrawerDescription className="text-muted-foreground mt-0.5 text-[13px] leading-5">
              Tell Orlon what you&apos;re into. &ldquo;For you&rdquo; matches
              real listings and explains why.
            </DrawerDescription>
          </>
        ) : (
          <>
            <DialogTitle className="text-lg leading-6 font-semibold tracking-tight">
              Tune Discover
            </DialogTitle>
            <DialogDescription className="text-muted-foreground mt-1 text-sm">
              Tell Orlon what you&apos;re into. &ldquo;For you&rdquo; ranks real
              listings against it and explains each match.
            </DialogDescription>
          </>
        )}
      </div>
      {isMobile && (
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Close Tune Discover"
          className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring -mt-0.5 -mr-1 grid size-9 shrink-0 place-items-center rounded-full transition-colors outline-none focus-visible:ring-[3px]"
        >
          <X className="size-[18px]" strokeWidth={1.8} />
        </button>
      )}
    </div>
  )

  const body = prefs.isLoading ? (
    <div className="grid h-60 place-items-center">
      <Loader2 className="text-muted-foreground size-5 animate-spin" />
    </div>
  ) : prefs.isError ? (
    <div className="flex flex-col items-center gap-3 px-6 pb-10 text-center">
      <p className="text-muted-foreground max-w-sm text-sm">
        {prefs.error instanceof Error
          ? prefs.error.message
          : "Couldn't load your profile."}
      </p>
      <Button
        variant="secondary"
        size="sm"
        className="rounded-full"
        onClick={() => void prefs.refetch()}
        disabled={prefs.isFetching}
      >
        {prefs.isFetching ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          "Try again"
        )}
      </Button>
    </div>
  ) : (
    <TuneForm
      key={JSON.stringify(prefs.data)}
      initial={prefs.data ?? EMPTY_PREFS}
      categories={categories}
      onDone={() => onOpenChange(false)}
    />
  )

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="flex flex-col" style={{ maxHeight: "92dvh" }}>
          {header}
          {body}
        </DrawerContent>
      </Drawer>
    )
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[86dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[600px]">
        {header}
        {body}
      </DialogContent>
    </Dialog>
  )
}

/** The home card that invites someone to personalise. */
export function PersonaliseCard({
  signedIn,
  onTune,
  onSignIn,
}: {
  signedIn: boolean
  onTune: () => void
  onSignIn: () => void
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_STANDARD }}
      className="bg-card border-border/60 relative flex flex-col gap-4 overflow-hidden rounded-2xl border p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <div
        aria-hidden
        className="from-foreground/[0.05] pointer-events-none absolute inset-0 bg-linear-to-r to-transparent"
      />
      <span className="bg-foreground text-background relative grid size-11 shrink-0 place-items-center rounded-2xl">
        <CompassIcon className="size-5" strokeWidth={1.8} />
      </span>
      <div className="relative min-w-0 flex-1">
        <p className="text-[15px] font-medium">Make Discover yours</p>
        <p className="text-muted-foreground text-[13px] leading-5">
          Add your interests, skills and goals, and &ldquo;For you&rdquo; picks
          real listings that fit, with the reason for each.
        </p>
      </div>
      <Button
        className="relative shrink-0 rounded-full px-4"
        onClick={signedIn ? onTune : onSignIn}
      >
        {signedIn ? (
          <>
            <Plus className="size-4" strokeWidth={2} />
            Personalise
          </>
        ) : (
          "Sign in to personalise"
        )}
      </Button>
    </motion.div>
  )
}
