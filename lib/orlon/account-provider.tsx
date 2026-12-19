"use client"

import { fetchClient } from "@/lib/fetch"
import { useModel } from "@/lib/model-store/provider"
import type { KoFiBilling } from "@/lib/orlon/billing"
import { mergeProfile } from "@/lib/orlon/profile-merge"
import { useTermsAcceptance } from "@/lib/orlon/terms-provider"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createContext, useCallback, useContext, useMemo } from "react"

export type OrlonPlan = "free" | "plus" | "pro"

export type OrlonAccountUser = {
  username: string
  created: number | null
  email: string | null
  plan: OrlonPlan | null
  planStatus: "active" | "expired" | "free" | null
  planUntil: number | null
  billing?: KoFiBilling | null
  planSource: "kofi" | "owner" | null
  planLapsed: Exclude<OrlonPlan, "free"> | null
  verified: boolean
  membershipEmailVerificationAvailable: boolean
  membershipEmailVerified: boolean
}

export type OrlonAccountState =
  | { state: "signedIn"; user: OrlonAccountUser }
  | { state: "pending"; user: OrlonAccountUser }
  | { state: "signedOut" }
  | { state: "unsure" }

export type OrlonProfile = {
  name: string | null
  color: string | null
  image: string | null
}

export type OrlonMfaRequired = {
  state: "mfa_required"
  username: string
}

export type OrlonSignInResult =
  | (OrlonAccountState & { codeSent?: boolean })
  | OrlonMfaRequired

type Credentials = {
  username: string
  password: string
  email?: string
  turnstile?: string
}

type AccountContextValue = {
  account: OrlonAccountState
  /** True only while the very first answer is still unknown. */
  isInitializing: boolean
  profile: OrlonProfile | null
  signIn: (
    kind: "login" | "signup",
    input: Credentials
  ) => Promise<OrlonSignInResult>
  verify: (action: "send" | "check", code?: string) => Promise<void>
  verifyMfa: (code: string, remember: boolean) => Promise<OrlonAccountState>
  signOut: () => Promise<void>
  refresh: () => Promise<OrlonAccountState>
}

const AccountContext = createContext<AccountContextValue | null>(null)

export const PLAN_LABELS: Record<OrlonPlan, string> = {
  free: "Free",
  plus: "Plus",
  pro: "Pro",
}

const ACCOUNT_KEY = ["orlon-account"]

async function readError(response: Response, fallback: string) {
  try {
    const data = await response.json()
    if (typeof data?.error === "string" && data.error) return data.error
  } catch {
    // fall through
  }
  return fallback
}

async function fetchAccount(fresh = false): Promise<OrlonAccountState> {
  const response = await fetch(`/api/orlon/account${fresh ? "?fresh=1" : ""}`, {
    cache: "no-store",
  })
  if (!response.ok) return { state: "unsure" }
  return (await response.json()) as OrlonAccountState
}

const PROFILE_CACHE_PREFIX = "orlon-profile:"

function readCachedProfile(username: string | null): OrlonProfile | undefined {
  if (!username || typeof window === "undefined") return undefined
  try {
    const raw = localStorage.getItem(`${PROFILE_CACHE_PREFIX}${username}`)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as Partial<OrlonProfile> | null
    if (!parsed || typeof parsed !== "object") return undefined
    return {
      name: typeof parsed.name === "string" ? parsed.name : null,
      color: typeof parsed.color === "string" ? parsed.color : null,
      image: typeof parsed.image === "string" ? parsed.image : null,
    }
  } catch {
    return undefined
  }
}

function writeCachedProfile(username: string | null, profile: OrlonProfile | null) {
  if (!username || typeof window === "undefined") return
  try {
    if (!profile) {
      localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${username}`)
      return
    }
    localStorage.setItem(`${PROFILE_CACHE_PREFIX}${username}`, JSON.stringify(profile))
  } catch {
    // ignore storage quota errors
  }
}

export function OrlonAccountProvider({
  initialAccount,
  initialProfile,
  children,
}: {
  initialAccount: OrlonAccountState | null
  initialProfile?: OrlonProfile | null
  children: React.ReactNode
}) {
  const queryClient = useQueryClient()
  const { refreshModels } = useModel()
  const { acceptTerms } = useTermsAcceptance()

  const { data, isPending } = useQuery({
    queryKey: ACCOUNT_KEY,
    queryFn: () => fetchAccount(),
    initialData: initialAccount ?? undefined,
    staleTime: 60_000,
    // "Unsure" means Orlon didn't answer; ask again shortly rather than
    // treating the person as signed out.
    refetchInterval: (query) =>
      query.state.data?.state === "unsure" ? 5_000 : false,
  })
  const account: OrlonAccountState = data ?? { state: "unsure" }

  const signedInUsername = account.state === "signedIn" ? account.user.username : null

  const { data: profile = null } = useQuery({
    queryKey: ["orlon-profile", signedInUsername],
    enabled: account.state === "signedIn",
    initialData: () => {
      if (initialProfile && initialAccount?.state === "signedIn" && initialAccount.user.username === signedInUsername) {
        return initialProfile
      }
      return readCachedProfile(signedInUsername)
    },
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }): Promise<OrlonProfile | null> => {
      const response = await fetch("/api/orlon/account/profile", {
        cache: "no-store",
        signal,
      })
      if (!response.ok) return null
      const value = await response.json()
      const fetched: OrlonProfile | null = value?.available
        ? {
            name: value.name ?? null,
            color: value.color ?? null,
            image: value.image ?? null,
          }
        : null
      // Never let a stale in-flight response (or one racing an optimistic
      // patch) clobber the profile already on screen or its local cache.
      const current =
        queryClient.getQueryData<OrlonProfile | null>([
          "orlon-profile",
          signedInUsername,
        ]) ?? readCachedProfile(signedInUsername)
      const next = mergeProfile(current, fetched)
      if (next !== current) writeCachedProfile(signedInUsername, next)
      else if (fetched && !current) writeCachedProfile(signedInUsername, next)
      return next
    },
  })

  const settle = useCallback(
    async (next: OrlonAccountState) => {
      queryClient.setQueryData(ACCOUNT_KEY, next)
      // Private per-viewer caches are dropped, never inherited by the next
      // account: the 3D library, gallery hearts and saved favorites.
      queryClient.removeQueries({ queryKey: ["create3d-library"] })
      queryClient.removeQueries({ queryKey: ["gallery"] })
      queryClient.removeQueries({ queryKey: ["gallery-spotlight"] })
      queryClient.removeQueries({ queryKey: ["favorite-models"] })
      await queryClient.invalidateQueries({ queryKey: ["orlon-profile"] })
      await queryClient.invalidateQueries({ queryKey: ["orlon-usage"] })
      // The model list depends on who is asking.
      await refreshModels()
    },
    [queryClient, refreshModels]
  )

  const signInMutation = useMutation({
    mutationFn: async ({
      kind,
      input,
    }: {
      kind: "login" | "signup"
      input: Credentials
    }) => {
      const response = await fetchClient(`/api/orlon/account/${kind}`, {
        method: "POST",
        body: JSON.stringify(input),
      })
      if (!response.ok)
        throw new Error(
          await readError(response, "That didn't work. Try again.")
        )
      return (await response.json()) as OrlonSignInResult
    },
  })

  const signIn = useCallback(
    async (kind: "login" | "signup", input: Credentials) => {
      const result = await signInMutation.mutateAsync({ kind, input })
      // A paused sign-in has not accepted terms or changed the account yet.
      if (result.state === "mfa_required") return result
      // Continuing through sign-in is acceptance of the current terms.
      acceptTerms()
      await settle(result)
      return result
    },
    [settle, signInMutation, acceptTerms]
  )

  const verifyMfa = useCallback(
    async (code: string, remember: boolean) => {
      const response = await fetchClient("/api/orlon/account/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ code, remember }),
      })
      if (!response.ok)
        throw new Error(
          await readError(response, "That code didn't work. Try again.")
        )
      const result = (await response.json()) as OrlonAccountState
      acceptTerms()
      await settle(result)
      return result
    },
    [settle, acceptTerms]
  )

  const verify = useCallback(
    async (action: "send" | "check", code?: string) => {
      const response = await fetchClient("/api/orlon/account/verify", {
        method: "POST",
        body: JSON.stringify(
          action === "check" ? { action, code } : { action }
        ),
      })
      if (!response.ok)
        throw new Error(
          await readError(response, "That didn't work. Try again.")
        )
      if (action === "check") {
        acceptTerms()
        await settle(await response.json())
      }
    },
    [settle, acceptTerms]
  )

  const signOut = useCallback(async () => {
    const response = await fetchClient("/api/orlon/account/logout", {
      method: "POST",
    })
    if (!response.ok)
      throw new Error(
        await readError(response, "Couldn't sign out. Try again.")
      )
    await settle({ state: "signedOut" })
  }, [settle])

  // Asks Orlon for a fresh answer. When the server reports a different plan
  // (e.g. a Ko-fi payment it has verified), models, usage and profile are
  // refreshed too, so new permissions apply without reloading the app.
  const refresh = useCallback(async (): Promise<OrlonAccountState> => {
    const next = await fetchAccount(true)
    const previous = queryClient.getQueryData<OrlonAccountState>(ACCOUNT_KEY)
    if (next.state === "unsure" && previous?.state === "signedIn") return next
    const planOf = (a?: OrlonAccountState) =>
      a && "user" in a ? `${a.user.plan}:${a.user.planStatus}` : a?.state
    if (planOf(previous) !== planOf(next)) await settle(next)
    else queryClient.setQueryData(ACCOUNT_KEY, next)
    return next
  }, [queryClient, settle])

  const value = useMemo<AccountContextValue>(
    () => ({
      account,
      isInitializing: isPending && !initialAccount,
      profile,
      signIn,
      verify,
      verifyMfa,
      signOut,
      refresh,
    }),
    [
      account,
      isPending,
      initialAccount,
      profile,
      signIn,
      verify,
      verifyMfa,
      signOut,
      refresh,
    ]
  )

  return (
    <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
  )
}

export function useOrlonAccount() {
  const context = useContext(AccountContext)
  if (!context)
    throw new Error("useOrlonAccount must be used within OrlonAccountProvider")
  return context
}

export type UsagePeriod = {
  percent: number | null
  resetsAt: number | null
  known: boolean
  spent: number | null
  limit: number | null
}

export type PromoUsage = UsagePeriod & {
  id: string
  name: string
  windowHours: number
}

export type AvailableModelUsage = {
  id: string
  name: string
  maker: string
  makerName: string
}

export type OrlonUsage = {
  signedIn: boolean
  day: UsagePeriod
  week: UsagePeriod
  month: UsagePeriod
  promoModels?: PromoUsage[]
  availableModels?: AvailableModelUsage[]
  images: { day: UsagePeriod; week: UsagePeriod }
  /** 3D Creator's daily builds (signed-in only). */
  models3d?: { high: UsagePeriod; drafts: UsagePeriod } | null
  streak?: { current: number; best: number } | null
  bankedResets: number
}

export function useOrlonUsage(enabled: boolean) {
  const { account } = useOrlonAccount()
  return useQuery({
    queryKey: ["orlon-usage", account.state === "signedIn" ? account.user.username : null],
    enabled: enabled && account.state !== "unsure",
    staleTime: 30_000,
    queryFn: async ({ signal }): Promise<OrlonUsage | null> => {
      const response = await fetch("/api/orlon/usage", { cache: "no-store", signal })
      if (!response.ok) return null
      const data = await response.json()
      return data?.available ? (data as OrlonUsage) : null
    },
  })
}

export type OrlonPlanInfo = {
  id: OrlonPlan
  name: string
  price: string | null
  tagline: string | null
  perks: string[]
  checkout: string | null
}

export type OrlonPlans = {
  plans: OrlonPlanInfo[]
  kofi: string | null
  manageUrl: string | null
  period: "month" | "year"
}

export function useOrlonPlans(
  enabled: boolean,
  initialData?: OrlonPlans | null
) {
  return useQuery({
    queryKey: ["orlon-plans"],
    enabled,
    // The plans page renders the catalog on the server, so its first paint is
    // already the finished page and this data is fresh, not a placeholder.
    initialData: initialData ?? undefined,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<OrlonPlans | null> => {
      const response = await fetch("/api/orlon/plans")
      if (!response.ok) return null
      const data = await response.json()
      return data?.available ? (data as OrlonPlans) : null
    },
  })
}
