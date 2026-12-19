/** Shapes returned by Orlon's existing owner console API (/v1/console). */

export type AdminPlan = "free" | "plus" | "pro"

export type AdminAlert = {
  level: "info" | "warn" | "bad" | string
  text: string
}

export type AdminCost = {
  chat?: number
  code?: number
  voice?: number
  image?: number
  model3d?: number
}

export type AdminModelDay = {
  n?: number
  err?: number
  cost?: number
  tin?: number
  tout?: number
  /** Total reply time in milliseconds. Divide by `c` for the average. */
  ms?: number
  /** Replies that completed successfully and were timed. */
  c?: number
}

export type AdminLatency = {
  n?: number
  sum?: number
  b?: number[]
}

export type AdminPlanDay = {
  req?: number
  errs?: number
  limited?: number
  capped?: number
}

export type AdminClientDay = {
  req?: number
  chat?: number
  dau?: number
}

export type AdminDay = {
  day: string
  refuseless?: { replies: number; cost: number }
  signupsTotal?: number
  dau?: number
  ok?: number
  errs?: number
  req?: Record<string, number>
  err?: Record<string, number>
  /** Older days stored a single number; current days are split by product. */
  cost?: AdminCost | number
  tin?: number
  tout?: number
  chars?: number
  secs?: number
  models?: Record<string, AdminModelDay>
  lat?: Record<string, AdminLatency>
  byPlan?: Record<string, AdminPlanDay>
  clients?: Record<string, AdminClientDay>
  logins?: { ok?: number; fail?: number; locked?: number; oauth?: number }
  countries?: Record<string, number>
  domains?: Record<string, number>
  hours?: number[]
  signups?: Record<string, number>
  ratings?: Record<string, { up?: number; down?: number }>
  events?: Record<string, number>
  refs?: Record<string, number>
  signupRefs?: Record<string, number>
  tech?: Record<string, number>
  devices?: number
  limited?: number
  capped?: number
  signedOut?: number
  auto?: number
  explicit?: number
  guests?: { start?: number; msg?: number; limit?: number }
}

export type AdminSpend = {
  day?: number
  week?: number
}

export type AdminBackup = {
  day?: string | null
  accounts?: number
  done?: boolean
}

export type AdminTopUser = {
  username: string
  cost?: number
  requests?: number
  chats?: number
  voice?: number
  country?: string | null
}

export type AdminStats = {
  users?: number
  withEmail?: number
  suspended?: number
  dau?: number
  wau?: number
  mau?: number
  active24h?: number
  plans?: Partial<Record<AdminPlan, number>>
  days?: AdminDay[]
  totals?: {
    req?: number
    errs?: number
    cost?: number
    tin?: number
    tout?: number
    chars?: number
    signups?: number
  }
  spend?: AdminSpend
  limits?: { daily?: number; weekly?: number }
  alertBudget?: number | string | null
  alerts?: AdminAlert[]
  reports?: number
  moderation?: boolean
  providers?: Record<string, number>
  domains?: Record<string, number>
  top?: AdminTopUser[]
  system?: {
    backups?: AdminBackup | null
    uncensored?: boolean
    cheaperModels?: boolean
    refuselessConfigured?: boolean
    botCheck?: boolean
    ownerAlerts?: boolean
  }
}

export type AdminProfile = {
  name?: string | null
  color?: string | null
  /** A data URL, kept with the account so every phone shows the same photo. */
  image?: string | null
  /** In a list, the photo is left out and this says whether one exists. */
  hasPhoto?: boolean
  at?: number | null
}

export type AdminUser = {
  username: string
  name?: string | null
  email?: string | null
  created?: number
  lastSeen?: number
  country?: string | null
  plan?: AdminPlan | null
  planUntil?: number | null
  planSince?: number | null
  manualGrant?: { plan: Exclude<AdminPlan, "free">; until: number | null } | null
  billing?: { plan: Exclude<AdminPlan, "free">; until: number | null; status: "active" | "expired" } | null
  suspended?: boolean
  suspendedUntil?: number | null
  suspendReason?: string | null
  creatorVerified?: boolean
  creatorBadge?: string | null
  verified?: boolean
  requests?: number
  chats?: number
  voice?: number
  tin?: number
  tout?: number
  cost?: number
  spend?: AdminSpend
  lastClient?: string | null
  model?: string | null
  /** Raw account records store a provider map; the detail endpoint returns a list. */
  providers?: string[] | Record<string, string>
  profile?: AdminProfile | null
  googleProfile?: { name?: string | null; image?: string | null } | null
  warnings?: Array<{ id?: string; at?: number; reason?: string }>
  note?: string | null
  banked_resets_count?: number
  last_usage_reset_at?: number | null
  limitDaily?: number | null
  limitWeekly?: number | null
  limitImageDaily?: number | null
  limitImageWeekly?: number | null
  active?: string[]
  attempts?: number
  lockedUntil?: number | null
  sessionVersion?: string
}

export type AdminUsers = {
  total: number
  users: AdminUser[]
}

export type AdminAudit = {
  log?: Array<{ t?: number; what?: string }>
}

export type AdminControls = {
  controls: {
    signupsOpen?: boolean
    guestOpen?: boolean
    voiceOpen?: boolean
    imagesOpen?: boolean
    galleryOpen?: boolean
    chatPaused?: boolean
    webPaused?: boolean
    pauseMessage?: string
    minVersion?: string
  }
  announcement: { text?: string; level?: string } | null
}

export type AdminModel = {
  id: string
  name: string
  usualName?: string
  provider?: string
  /** Which API serves the model ("via MartLLM" / "via GPU Router" / "via TokenRouter" / provider name). */
  sourceApi?: string
  /** USD per 1M tokens (live MartLLM price when known). */
  inputUsd?: number
  outputUsd?: number
  logo?: string
  description?: string
  vision?: boolean
  reasoning?: boolean
  free?: boolean
  unlimited?: boolean
  removed?: boolean
  added?: boolean
  defaultTier?: string
  relativeCost?: number
  in?: number
  out?: number
  usageWeight?: number
  promo?: AdminPromoModel | null
  protected?: boolean
}

export type AdminPromoModel = {
  name?: string
  /** Requests per window for this model. */
  limit: number
  /** How long the request window lasts, in hours. */
  windowHours: number
  enabled?: boolean
}

export type AdminCodeModel = {
  id: string
  name: string
  usualName?: string
  provider?: string
  /** Which API serves the model ("via MartLLM" / "via GPU Router" / "via TokenRouter" / provider name). */
  sourceApi?: string
  /** USD per 1M tokens (live MartLLM price when known). */
  inputUsd?: number
  outputUsd?: number
  /** The tier in Orlon Code. */
  tier: string
  /** The tier in chat, shown only as context. */
  chatTier?: string
  free?: boolean
  unlimited?: boolean
  usageWeight?: number
  /** When set, the model gets its own message window instead of the shared allowance. */
  promo?: AdminPromoModel | null
  vision?: boolean
  reasoning?: boolean
  uncensored?: boolean
  context?: number
  in?: number
  out?: number
  eligible: boolean
  enabled: boolean
  plans?: { free: boolean; plus: boolean; pro: boolean }
  reason?: string
}

export type AdminCodeModels = {
  models: AdminCodeModel[]
  codeTiers: Record<string, string>
  codeWeights?: Record<string, number>
  promoModels?: Record<string, AdminPromoModel>
  /** False until the first Code save pins the list. */
  configured: boolean
  enabled: number
  total: number
}

export type AdminNewModel = {
  id: string
  name: string
  provider?: string
  sourceApi?: string
  inputUsd?: number
  outputUsd?: number
  description?: string
  vision?: boolean
  reasoning?: boolean
  tools?: boolean
  priceUnknown?: boolean
  created?: number
  context?: number
  in?: number
  out?: number
  free?: boolean
  unlimited?: boolean
  hf?: string
  defaultTier?: string
  cost?: number
}

export type AdminPlanSpec = {
  daily: number
  window: number
  windowOn: boolean
  weekly: number
  monthly: number
  requestMax: number
  voiceDaily?: number
  voiceWeekly?: number
  voiceMonthly?: number
  imageDaily: number
  imageWeekly: number
  imageMonthly: number
  model3dDaily?: number
  draft3dDaily?: number
  maxTokens: number
  efforts?: string[]
}

export type AdminPlanInfo = {
  name: string
  price?: string | null
  now: AdminPlanSpec
}

export type AdminConfig = {
  config?: Record<string, unknown> & {
    models?: Record<string, string>
    removed?: string[]
    names?: Record<string, string>
    unlimited?: string[]
    chatWeights?: Record<string, number>
    codeTiers?: Record<string, string>
    codeWeights?: Record<string, number>
    promoModels?: Record<string, AdminPromoModel>
    plans?: Partial<Record<AdminPlan, Partial<AdminPlanSpec>>>
  }
  models: AdminModel[]
  chatWeights?: Record<string, number>
  plans?: Partial<Record<AdminPlan, AdminPlanInfo>>
  guestMessages?: number
  network?: { daily?: number; weekly?: number; monthly?: number }
  moderation?: boolean
  alertBudget?: number | string
  freeDaily?: {
    enabled?: boolean
    cap?: number
    day?: string
    today?: string
    override?: string
  }
}

export type AdminNewModels = {
  autoSynced?: boolean
  gatewayErrors?: string[]
  models: AdminNewModel[]
}

export type AdminReport = {
  id: string
  t: number
  user: string | null
  model: string | null
  reason: string | null
  text: string
  ask: string
}

export type AdminReports = {
  reports: AdminReport[]
}

/** Ko-fi memberships: the payment log and payments waiting for an account. */
export type AdminKofiEntry = {
  t: number
  tx?: string
  type?: string
  tier?: string
  amount?: string
  currency?: string
  from?: string
  email?: string
  user?: string
  plan?: "plus" | "pro"
  result?: string
  until?: number
  claimed?: boolean
}
export type AdminKofi = {
  configured: boolean
  page: string | null
  webhook: string
  log: AdminKofiEntry[]
  waiting: Array<{
    email: string
    payments: Array<{ tx: string; plan: string; at: number; from?: string; tier?: string }>
  }>
}

/** The in-app "What's new" notes, keyed by app version. */
export type AdminWhatsNewEntry = {
  version: string
  title: string
  items: [string, string][]
  updated: number
}
export type AdminWhatsNew = { entries: Record<string, AdminWhatsNewEntry> }

/** App crash and bug reports, grouped into issues by fingerprint. */
export type AdminDiagStatus = "open" | "investigating" | "resolved" | "ignored"
export type AdminDiagSeverity = "low" | "medium" | "high" | "critical"
export type AdminDiagSummary = {
  range: "24h" | "7d" | "30d"
  retentionDays: number
  counts: { today: number; week: number; uniqueInstalls: number; openIssues: number; totalIssues: number }
  trend?: { label: string; count: number }[]
}
export type AdminDiagIssue = {
  fingerprint: string
  error_name: string
  error_type: string
  error_message: string
  feature: string
  status: AdminDiagStatus
  severity: AdminDiagSeverity
  occurrence_count: number
  install_count: number
  first_seen: string
  last_seen: string
  versions: Record<string, number>
  devices: Record<string, number>
  manual_count: number
  auto_count: number
  possible_regression?: boolean
}
export type AdminDiagIssues = { total: number; issues: AdminDiagIssue[] }

/** Google sign-in links, for a security review of older ones. */
export type AdminOAuthAudit = {
  total: number
  legacy: number
  passwordLegacy: number
  links: {
    username: string
    email: string | null
    created: number | null
    linkedAt: number | null
    legacy: boolean
    hasPassword: boolean
  }[]
}
