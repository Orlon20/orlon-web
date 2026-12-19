import { MODEL_DEFAULT } from "@/lib/config"

export type ResolvedModel = {
  id: string
  /** The model that was asked for, when it was replaced. */
  replaced: string | null
}

/**
 * The model a chat should actually send to. A saved chat or favorite can
 * outlive the catalog: the model may have been removed or moved to a plan
 * the person no longer has. Sending that id would fail before any answer,
 * so fall back to Orlon's default instead.
 *
 * An empty catalog means it has not loaded (or the request failed), not that
 * every model is missing. In that case the requested id is kept, so a
 * transient catalog outage does not silently change the person's choice.
 */
export function resolveModel(
  requested: string | null | undefined,
  availableIds: readonly string[],
  fallback: string = MODEL_DEFAULT
): ResolvedModel {
  const wanted = requested || fallback
  if (!availableIds.length) return { id: wanted, replaced: null }
  if (availableIds.includes(wanted)) return { id: wanted, replaced: null }
  if (availableIds.includes(fallback)) return { id: fallback, replaced: wanted }
  return { id: availableIds[0], replaced: wanted }
}
