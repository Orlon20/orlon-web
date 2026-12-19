import { toast } from "@/components/ui/toast"
import { Chats } from "@/lib/chat-store/types"
import { MODEL_DEFAULT } from "@/lib/config"
import { useModel as useModelCatalog } from "@/lib/model-store/provider"
import { resolveModel } from "@/lib/models/resolve"
import type { UserProfile } from "@/lib/user/types"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

interface UseModelProps {
  currentChat: Chats | null
  user: UserProfile | null
  updateChatModel?: (chatId: string, model: string) => Promise<void>
  chatId: string | null
}

/**
 * Hook to manage the current selected model with proper fallback logic
 * Handles both cases: with existing chat (persists to DB) and without chat (local state only)
 * @param currentChat - The current chat object
 * @param user - The current user object
 * @param updateChatModel - Function to update chat model in the database
 * @param chatId - The current chat ID
 * @returns Object containing selected model and handler function
 */
export function useModel({
  currentChat,
  user,
  updateChatModel,
  chatId,
}: UseModelProps) {
  const { models, isLoading: catalogLoading } = useModelCatalog()
  // The catalog also lists locked models for the upgrade dialog. Only the
  // ones this person can actually send to count as available here.
  const availableIds = useMemo(
    () =>
      models
        .filter((model) => model.accessible !== false)
        .map((model) => model.id),
    [models]
  )
  // Chat model > first favorite model > default, then checked against the
  // catalog. A saved chat can outlive a model being removed or moved to a
  // higher plan; sending that id would fail before any answer.
  const requestedModel =
    currentChat?.model || user?.favorite_models?.[0] || MODEL_DEFAULT
  const resolved = useMemo(
    () => resolveModel(requestedModel, availableIds),
    [requestedModel, availableIds]
  )

  // Use local state only for temporary overrides, derive base value from props
  const [localSelectedModel, setLocalSelectedModel] = useState<string | null>(
    null
  )
  const localResolved = useMemo(
    () =>
      localSelectedModel
        ? resolveModel(localSelectedModel, availableIds)
        : null,
    [localSelectedModel, availableIds]
  )
  const selectedModel = localResolved?.id || resolved.id

  // Say once why a saved choice changed, and drop an invalid local override.
  const warnedModel = useRef<string | null>(null)
  useEffect(() => {
    if (!catalogLoading && models.length === 0) return
    const replaced = localResolved?.replaced || resolved.replaced
    if (!replaced || warnedModel.current === replaced) return
    warnedModel.current = replaced
    toast({
      title: "That model isn't available anymore. Switched to the default model.",
      status: "info",
    })
    if (localResolved?.replaced) setLocalSelectedModel(null)
  }, [
    catalogLoading,
    models.length,
    localResolved?.replaced,
    resolved.replaced,
  ])

  // Function to handle model changes with proper validation and error handling
  const handleModelChange = useCallback(
    async (newModel: string) => {
      // For authenticated users without a chat, we can't persist yet
      // but we still allow the model selection for when they create a chat
      if (!user?.id && !chatId) {
        // For unauthenticated users without chat, just update local state
        setLocalSelectedModel(newModel)
        return
      }

      // For authenticated users with a chat, persist the change
      if (chatId && updateChatModel && user?.id) {
        // Optimistically update the state
        setLocalSelectedModel(newModel)

        try {
          await updateChatModel(chatId, newModel)
          // Clear local override since it's now persisted in the chat
          setLocalSelectedModel(null)
        } catch (err) {
          // Revert on error
          setLocalSelectedModel(null)
          console.error("Failed to update chat model:", err)
          toast({
            title: "Failed to update chat model",
            status: "error",
          })
          throw err
        }
      } else if (user?.id) {
        // Authenticated user but no chat yet - just update local state
        // The model will be used when creating a new chat
        setLocalSelectedModel(newModel)
      }
    },
    [chatId, updateChatModel, user?.id]
  )

  return {
    selectedModel,
    handleModelChange,
  }
}
