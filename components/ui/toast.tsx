"use client"

import { CheckCircle, Info, Warning } from "@phosphor-icons/react/dist/ssr"
import { toast as sonnerToast } from "sonner"
import { Button } from "./button"

type ToastProps = {
  id: string | number
  title: string
  description?: string
  button?: {
    label: string
    onClick: () => void
  }
  status?: "error" | "info" | "success" | "warning"
}

function Toast({ title, description, button, id, status }: ToastProps) {
  return (
    <div className="border-border-floating bg-popover shadow-elevated flex items-center overflow-hidden rounded-2xl border p-4">
      <div className="flex flex-1 items-center">
        {status === "error" ? (
          <Warning className="text-destructive mr-3 size-4" />
        ) : null}
        {status === "info" ? (
          <Info className="text-primary mr-3 size-4" />
        ) : null}
        {status === "success" ? (
          <CheckCircle className="text-success mr-3 size-4" />
        ) : null}
        {status === "warning" ? (
          <Warning className="text-warning mr-3 size-4" />
        ) : null}
        <div className="w-full">
          <p className="text-foreground text-sm font-medium">{title}</p>
          {description && (
            <p className="text-muted-foreground mt-1 text-sm">{description}</p>
          )}
        </div>
      </div>
      {button ? (
        // The only part of a toast that takes clicks. Everything else is
        // transparent to the pointer, so a toast never blocks the app under it.
        <div className="shrink-0" style={{ pointerEvents: "auto" }}>
          <Button
            size="sm"
            onClick={() => {
              button?.onClick()
              sonnerToast.dismiss(id)
            }}
            type="button"
            variant="secondary"
          >
            {button?.label}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function toast(toast: Omit<ToastProps, "id">) {
  return sonnerToast.custom(
    (id) => (
      <Toast
        id={id}
        title={toast.title}
        description={toast?.description}
        button={toast?.button}
        status={toast?.status}
      />
    ),
    {
      position: "top-center",
    }
  )
}

export { toast }
