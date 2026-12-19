import { saveFinalAssistantMessage } from "@/app/api/chat/db"
import type {
  ChatApiParams,
  LogUserMessageParams,
  StoreAssistantMessageParams,
  SupabaseClientType,
} from "@/app/types/api.types"
import { FREE_MODELS_IDS, NON_AUTH_ALLOWED_MODELS } from "@/lib/config"
import { getProviderForModel } from "@/lib/openproviders/provider-map"
import { sanitizeUserInput } from "@/lib/sanitize"
import { validateUserIdentity } from "@/lib/server/api"
import { reserveUsage, type UsageReservation } from "@/lib/usage"
import { getUserKey, type ProviderWithoutOllama } from "@/lib/user-keys"

export type ChatAuthorization = {
  supabase: SupabaseClientType | null
  /** The message this request already paid for, if any. */
  reservation: UsageReservation | null
}

/**
 * Verify the request may run, then take its message from the allowance.
 *
 * The allowance is reserved here, before any model is called, and the slot is
 * consumed even if the answer is later cancelled: the tokens may already have
 * been generated, and a refund on abort would let a script spend a day's
 * allowance by cancelling in a loop. A failure before the reply starts hands
 * the slot back (see `releaseUsage` in the route).
 */
export async function validateAndTrackUsage({
  userId,
  model,
  isAuthenticated,
  unlimited,
}: ChatApiParams & { unlimited?: boolean }): Promise<ChatAuthorization> {
  const supabase = await validateUserIdentity(userId, isAuthenticated)
  if (!supabase) return { supabase: null, reservation: null }

  // Check if user is authenticated
  if (!isAuthenticated) {
    // For unauthenticated users, only allow specific models
    if (!NON_AUTH_ALLOWED_MODELS.includes(model)) {
      throw new Error(
        "This model requires authentication. Please sign in to access more models."
      )
    }
  } else {
    // For authenticated users, check API key requirements
    const provider = getProviderForModel(model)

    if (
      provider !== "ollama" &&
      provider !== "gpu-router" &&
      provider !== "martllm" &&
      provider !== "tokenrouter"
    ) {
      const userApiKey = await getUserKey(
        userId,
        provider as ProviderWithoutOllama
      )

      // If no API key and model is not in free list, deny access
      if (!userApiKey && !FREE_MODELS_IDS.includes(model)) {
        throw new Error(
          `This model requires an API key for ${provider}. Please add your API key in settings or use a free model.`
        )
      }
    }
  }

  // One message is taken atomically, so concurrent sends cannot both spend the
  // last message of the day. Unlimited models are not metered at all.
  const reservation = unlimited
    ? null
    : await reserveUsage(supabase, userId, model, isAuthenticated)

  return { supabase, reservation }
}

export async function logUserMessage({
  supabase,
  userId,
  chatId,
  content,
  attachments,
  message_group_id,
}: LogUserMessageParams): Promise<void> {
  if (!supabase) return

  const { error } = await supabase.from("messages").insert({
    chat_id: chatId,
    role: "user",
    content: sanitizeUserInput(content),
    experimental_attachments: attachments,
    user_id: userId,
    message_group_id,
  })

  if (error) {
    console.error("Error saving user message:", error)
  }
}

export async function storeAssistantMessage({
  supabase,
  chatId,
  messages,
  message_group_id,
  model,
}: StoreAssistantMessageParams): Promise<void> {
  if (!supabase) return
  try {
    await saveFinalAssistantMessage(
      supabase,
      chatId,
      messages,
      message_group_id,
      model
    )
  } catch (err) {
    console.error("Failed to save assistant messages:", err)
  }
}
