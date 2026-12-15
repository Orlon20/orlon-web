"use client"

import { adminFetch } from "@/lib/admin/client"
import type {
  AdminAudit,
  AdminCodeModels,
  AdminDiagIssues,
  AdminDiagSummary,
  AdminKofi,
  AdminOAuthAudit,
  AdminWhatsNew,
  AdminConfig,
  AdminControls,
  AdminNewModels,
  AdminReports,
  AdminStats,
  AdminUser,
  AdminUsers,
} from "@/lib/admin/types"
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useEffect } from "react"

const STALE = 30_000

export function useAdminStats(days = 30, enabled = true) {
  return useQuery({
    queryKey: ["admin", "stats", days],
    queryFn: () => adminFetch<AdminStats>(`/stats?days=${days}`),
    staleTime: STALE,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

/**
 * Every account that matches, loaded a page at a time. The owner API answers 50 accounts per page, so this keeps
 * asking for the next page until it has them all; filters in the console then see everyone, not only the newest.
 */
export function useAdminUsers(query: string, enabled = true) {
  const q = query.trim()
  const result = useInfiniteQuery({
    queryKey: ["admin", "users", q],
    queryFn: ({ pageParam }) =>
      adminFetch<AdminUsers>(
        `/users?page=${pageParam}${q ? `&q=${encodeURIComponent(q)}` : ""}`
      ),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.users.length, 0)
      return last.users.length > 0 && loaded < last.total
        ? pages.length + 1
        : undefined
    },
    staleTime: STALE,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = result
  useEffect(() => {
    if (enabled && hasNextPage && !isFetching && !isFetchNextPageError) {
      void fetchNextPage()
    }
  }, [enabled, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage])
  return result
}

/** The five newest accounts, for the overview. One page, never the whole list. */
export function useAdminNewestUsers(enabled = true) {
  return useQuery({
    queryKey: ["admin", "newest-users"],
    queryFn: () => adminFetch<AdminUsers>("/users?page=1"),
    select: (data) => data.users.slice(0, 5),
    staleTime: STALE,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

export function useAdminUser(username: string, enabled = true) {
  return useQuery({
    queryKey: ["admin", "user", username],
    queryFn: () => adminFetch<AdminUser>(`/user/${encodeURIComponent(username)}`),
    staleTime: STALE,
    retry: false,
    refetchOnWindowFocus: false,
    enabled: Boolean(username) && enabled,
  })
}

export function useAdminControls(enabled = true) {
  return useQuery({
    queryKey: ["admin", "controls"],
    queryFn: () => adminFetch<AdminControls>("/controls"),
    staleTime: 15_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

export function useAdminConfig(enabled = true) {
  return useQuery({
    queryKey: ["admin", "config"],
    queryFn: () => adminFetch<AdminConfig>("/config"),
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

/** Which catalogue models are available in Orlon Code. */
export function useAdminCodeModels(enabled = true) {
  return useQuery({
    queryKey: ["admin", "code-models"],
    queryFn: () => adminFetch<AdminCodeModels>("/code/models"),
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

/** New public chat models discovered upstream, waiting for the owner. */
export function useAdminNewModels(enabled = true) {
  return useQuery({
    queryKey: ["admin", "models-new"],
    queryFn: () => adminFetch<AdminNewModels>("/models/new"),
    staleTime: 2 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

export function useAdminReports(enabled = true) {
  return useQuery({
    queryKey: ["admin", "reports"],
    queryFn: () => adminFetch<AdminReports>("/reports"),
    staleTime: 15_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

/** Ko-fi payments, owner only (they carry email addresses). */
export function useAdminKofi(enabled = true) {
  return useQuery({
    queryKey: ["admin", "kofi"],
    queryFn: () => adminFetch<AdminKofi>("/kofi"),
    staleTime: 15_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

/** The release notes people see in the app, owner only. */
export function useAdminWhatsNew(enabled = true) {
  return useQuery({
    queryKey: ["admin", "whats-new"],
    queryFn: () => adminFetch<AdminWhatsNew>("/whats-new"),
    staleTime: STALE,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

/** App crash and bug reports, owner only (reports can contain what people typed). */
export function useAdminDiagSummary(range: "24h" | "7d" | "30d", enabled = true) {
  return useQuery({
    queryKey: ["admin", "diagnostics", "summary", range],
    queryFn: () => adminFetch<AdminDiagSummary>(`/diagnostics/summary?range=${range}`),
    staleTime: 15_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

export function useAdminDiagIssues(status: string, q: string, enabled = true) {
  const params = new URLSearchParams({ status, ...(q.trim() ? { q: q.trim() } : {}), limit: "100" })
  return useQuery({
    queryKey: ["admin", "diagnostics", "issues", status, q.trim()],
    queryFn: () => adminFetch<AdminDiagIssues>(`/diagnostics/issues?${params}`),
    staleTime: 15_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

/**
 * The Google sign-in review walks every account, so it runs only when asked
 * (enabled stays false until the owner presses the button).
 */
export function useAdminOAuthAudit(enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "oauth-audit"],
    queryFn: () => adminFetch<AdminOAuthAudit>("/oauth-audit"),
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

export function useAdminAudit(enabled = true) {
  return useQuery({
    queryKey: ["admin", "audit"],
    queryFn: () => adminFetch<AdminAudit>("/audit"),
    staleTime: STALE,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

export type AdminGrantRow = {
  id: string
  username: string
  name: string | null
  email: string | null
  permissions: string[]
  grantedBy: string
  grantedAt: number
  updatedAt: number
}

export function useAdminAdmins(enabled = true) {
  return useQuery({
    queryKey: ["admin", "admins"],
    queryFn: () =>
      adminFetch<{ admins: AdminGrantRow[]; owners: string[] }>("/admins"),
    staleTime: 15_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

export function useAdminGrant(accountId: string, enabled = true) {
  return useQuery({
    queryKey: ["admin", "admins", accountId],
    queryFn: () =>
      adminFetch<{ admin: AdminGrantRow | null; owner: boolean }>(
        `/admins?id=${encodeURIComponent(accountId)}`
      ),
    staleTime: 15_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled: Boolean(accountId) && enabled,
  })
}

export function useAdminAccessMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      path,
      body,
      method,
    }: {
      path: string
      body?: unknown
      method?: string
    }) => adminFetch<unknown>(path, { method, body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "admins"] })
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] })
    },
  })
}

export function useAdminSecurityStatus(enabled = true) {
  return useQuery({
    queryKey: ["admin", "security-status"],
    queryFn: () =>
      adminFetch<{
        ok: boolean
        user: {
          username: string
          name: string | null
          email: string | null
          created: number
        }
        isOwner: boolean
        permissions: string[]
        mfaSource: "admin" | "account" | null
        mfaEnrolledAt: number | null
        recoveryRemaining: number
        sessionExpiresAt: number
        mfaAt: number
      }>("/auth/status"),
    staleTime: 10_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

export function useSecurityAudit(enabled = true) {
  return useQuery({
    queryKey: ["admin", "security-audit"],
    queryFn: () =>
      adminFetch<{
        entries: Array<{
          seq: number
          at: number
          actorId: string
          actorUsername: string
          action: string
          target: string | null
          detail: Record<string, unknown> | null
          prevHash: string
          hash: string
        }>
        verified: boolean
        brokenAt: number | null
        total: number
      }>("/security/audit"),
    staleTime: 15_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled,
  })
}

/** One call for the small, explicit account and platform actions. */
export function useAdminAction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      path,
      body,
      method = "POST",
    }: {
      path: string
      body?: unknown
      method?: string
    }) => adminFetch<unknown>(path, { method, body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin"] })
    },
  })
}
