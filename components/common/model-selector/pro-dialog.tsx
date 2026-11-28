"use client"

import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { APP_NAME } from "@/lib/config"
import { useModel } from "@/lib/model-store/provider"
import type { ModelConfig } from "@/lib/models/types"
import Image from "next/image"

type ProModelDialogProps = {
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
  currentModel: string
}

function tierLabel(tier: ModelConfig["orlonTier"]) {
  if (!tier || tier === "free") return ""
  return `Orlon ${tier.charAt(0).toUpperCase()}${tier.slice(1)}`
}

export function ProModelDialog({
  isOpen,
  setIsOpen,
  currentModel,
}: ProModelDialogProps) {
  const { models } = useModel()
  const isMobile = useBreakpoint(768)
  const model = models.find((entry) => entry.id === currentModel)
  const plan = tierLabel(model?.orlonTier)

  const requirement = plan
    ? `${plan} is required to use this model.`
    : "An Orlon account is required to use this model."

  const detail = plan
    ? `This model is included with ${plan}. Sign in to an Orlon account with ${plan} access to use it.`
    : "Sign in to Orlon to use this model. Guest access is limited to the models marked as available."

  const renderContent = () => (
    <div className="flex max-h-[70vh] flex-col" key={currentModel}>
      <div className="relative">
        <Image
          src="/banner_ocean.jpg"
          alt={`Orlon access`}
          width={400}
          height={128}
          className="h-32 w-full object-cover"
        />
      </div>

      <div className="px-6 pt-4 text-center text-lg leading-tight font-medium">
        {requirement}
      </div>

      <div className="flex-grow overflow-y-auto">
        <div className="px-6 py-4">
          <p className="text-muted-foreground">{detail}</p>
          <p className="text-muted-foreground mt-3 text-sm">
            Orlon checks plan access and usage limits on the server when you
            send a message.
          </p>

          <div className="mt-5 flex justify-center gap-3">
            <Button
              className="w-full"
              onClick={() => setIsOpen(false)}
              size="sm"
              type="button"
            >
              Got it
            </Button>
          </div>
        </div>
      </div>
    </div>
  )

  if (isMobile) {
    return (
      <Drawer open={isOpen} onOpenChange={setIsOpen}>
        <DrawerContent className="px-0">
          <DrawerHeader className="sr-only">
            <DrawerTitle>{APP_NAME} model access</DrawerTitle>
          </DrawerHeader>
          {renderContent()}
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="[&>button:last-child]:bg-background gap-0 overflow-hidden rounded-3xl p-0 shadow-xs sm:max-w-md [&>button:last-child]:rounded-full [&>button:last-child]:p-1">
        <DialogHeader className="sr-only">
          <DialogTitle>{APP_NAME} model access</DialogTitle>
        </DialogHeader>
        {renderContent()}
      </DialogContent>
    </Dialog>
  )
}
