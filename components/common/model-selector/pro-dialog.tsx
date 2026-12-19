"use client"

import { OrlonAuthDialog } from "@/app/components/layout/account/orlon-auth-dialog"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { ModelIcon } from "@/components/common/model-icon"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { useModel } from "@/lib/model-store/provider"
import { PLAN_LABELS, useOrlonAccount } from "@/lib/orlon/account-provider"
import { cleanModelDisplayName } from "@/lib/orlon/provider-label"
import { ArrowRight, LockKeyhole } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

const PLAN_RANK = { free: 0, plus: 1, pro: 2 } as const

export function ProModelDialog({
  isOpen,
  setIsOpen,
  currentModel,
  onLeavePicker,
  onChooseAnother,
}: {
  isOpen: boolean
  setIsOpen: (open: boolean) => void
  currentModel: string
  onLeavePicker: () => void
  onChooseAnother: () => void
}) {
  const { models, refreshModels } = useModel()
  const { account, refresh } = useOrlonAccount()
  const [authMode, setAuthMode] = useState<"login" | "verify" | null>(null)
  const [checking, setChecking] = useState(false)
  const [checked, setChecked] = useState(false)
  const isMobile = useBreakpoint(768)
  const model = models.find((entry) => entry.id === currentModel)
  const tier = model?.orlonTier
  const plan = tier && tier !== "free" ? `Orlon ${PLAN_LABELS[tier]}` : null
  const activePlan = account.state === "signedIn" ? account.user.plan : null
  const needsUpgrade = Boolean(plan && activePlan && tier && PLAN_RANK[activePlan] < PLAN_RANK[tier])
  const Header = isMobile ? DrawerHeader : DialogHeader
  const Title = isMobile ? DrawerTitle : DialogTitle
  const Description = isMobile ? DrawerDescription : DialogDescription
  const signedOut = account.state === "signedOut"
  const pending = account.state === "pending"
  const detail = pending
    ? "Verify your Orlon email to continue."
    : signedOut
      ? plan ? `Available with ${plan}. Sign in to check your access.` : "Sign in to use this model."
      : needsUpgrade
        ? `This model is available with ${plan}.`
        : "Check your model access again or choose another model."

  const close = (open: boolean) => {
    if (!open) setChecked(false)
    setIsOpen(open)
  }

  const signIn = () => {
    close(false)
    onLeavePicker()
    setAuthMode(pending ? "verify" : "login")
  }

  const checkAccess = async () => {
    setChecking(true)
    try {
      await refresh()
      await refreshModels()
      setChecked(true)
    } catch {
      setChecked(true)
    } finally {
      setChecking(false)
    }
  }

  const hasAccess = model?.accessible === true
  const content = (
    <div className="flex min-h-0 flex-col gap-5 overflow-y-auto px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
      <Header className="gap-2 p-0 text-left">
        <span className="bg-muted text-muted-icon mb-1 grid size-11 place-items-center rounded-xl">
          {model ? <ModelIcon model={model} /> : <LockKeyhole aria-hidden="true" className="size-5" />}
        </span>
        <Title className="pr-8 text-lg font-semibold tracking-tight">{model?.name ? cleanModelDisplayName(model.name) : "Model access"}</Title>
        <Description className="pr-2 leading-5">{detail}</Description>
      </Header>

      {checked && (
        <p className="text-muted-foreground text-sm" role="status">
          {hasAccess ? "This model is available to you now." : "This model is still unavailable for your account."}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <Button type="button" variant="ghost" className="min-h-10 rounded-xl pointer-coarse:min-h-11" onClick={() => {
          close(false)
          onChooseAnother()
        }}>
          Choose another model
        </Button>
        {signedOut || pending ? (
          <Button type="button" className="min-h-10 rounded-xl pointer-coarse:min-h-11" onClick={signIn}>
            {pending ? "Verify email" : "Sign in"}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        ) : needsUpgrade ? (
          <Button asChild className="min-h-10 rounded-xl pointer-coarse:min-h-11">
            <Link href="/upgrade" onNavigate={() => {
              close(false)
              onLeavePicker()
            }}>
              View plans
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Button>
        ) : (
          <Button type="button" className="min-h-10 rounded-xl pointer-coarse:min-h-11" disabled={checking} onClick={
            hasAccess ? () => { close(false); onChooseAnother() } : checkAccess
          }>
            {checking ? "Checking…" : hasAccess ? "Back to models" : "Check access"}
          </Button>
        )}
      </div>
    </div>
  )

  return (
    <>
      {isMobile ? (
        <Drawer open={isOpen} onOpenChange={close}>
          <DrawerContent className="bg-card data-[vaul-drawer-direction=bottom]:max-h-[min(90dvh,520px)]">{content}</DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={isOpen} onOpenChange={close}>
          <DialogContent className="bg-card max-h-[min(90dvh,480px)] gap-0 overflow-hidden p-0 sm:max-w-sm">
            {content}
          </DialogContent>
        </Dialog>
      )}
      {authMode && (
        <OrlonAuthDialog
          open
          onOpenChange={(open) => { if (!open) setAuthMode(null) }}
          initialMode={authMode}
        />
      )}
    </>
  )
}
