import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import Script from "next/script"
import "./globals.css"
import { OrlonMfaChallenge } from "@/app/components/layout/account/orlon-mfa-challenge"
import { ThemeSync } from "@/app/components/theme/theme-sync"
import { MotionProvider } from "@/components/motion-primitives/motion-provider"
import { SidebarProvider } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ChatsProvider } from "@/lib/chat-store/chats/provider"
import { ChatSessionProvider } from "@/lib/chat-store/session/provider"
import { ModelProvider } from "@/lib/model-store/provider"
import {
  OrlonAccountProvider,
  type OrlonAccountState,
  type OrlonProfile,
} from "@/lib/orlon/account-provider"
import { apiFetch } from "@/lib/orlon/api-client"
import { getSession } from "@/lib/orlon/session"
import { hasCurrentTerms, TERMS_COOKIE } from "@/lib/orlon/terms"
import { TermsProvider } from "@/lib/orlon/terms-provider"
import { getAccountTheme } from "@/lib/orlon/theme-store"
import { ProjectsProvider } from "@/lib/projects/provider"
import { IS_STAGING, SITE_NAME, SITE_URL, SOCIAL_IMAGE } from "@/lib/seo"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import {
  DEFAULT_THEME,
  getThemeStorageKey,
  isAccentId,
  isThemeId,
  publicAppearanceScript,
  THEME_IDS,
  THEME_STORAGE_KEY,
  themeSeedScript,
} from "@/lib/theme"
import { UserPreferencesProvider } from "@/lib/user-preference-store/provider"
import { DevicePreferencesProvider } from "@/lib/user-preference-store/device-context"
import {
  DEVICE_PREFS_COOKIE,
  devicePrefsSeedScript,
  parseDevicePrefsCookie,
} from "@/lib/user-preference-store/device-cookie"
import {
  defaultPreferences,
  PREFERENCES_COOKIE,
  type UserPreferences,
} from "@/lib/user-preference-store/utils"
import { UserProvider } from "@/lib/user-store/provider"
import { getUserProfile } from "@/lib/user/api"
import { ThemeProvider } from "next-themes"
import { cookies, headers } from "next/headers"
import type { CSSProperties } from "react"
import { LayoutClient } from "./layout-client"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

// The page resizes with the on-screen keyboard (the composer stays above it
// without a jump), and safe-area insets are available to the layout.
// `themeColor` tints the mobile browser chrome to match the page. The default
// theme is Graphite (dark), so its matches come first; a Porcelain or Paper
// reader still gets the light pair. Without this the chrome stays white on a
// black app.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#121214" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
  ],
}

const siteUrl = new URL(SITE_URL)

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: "Orlon | AI for Chat, Research, Code & Creativity",
    template: `${SITE_NAME} | %s`,
  },
  description:
    "Orlon helps you research with sources, write, code, generate images, build in 3D, and find opportunities.",
  applicationName: SITE_NAME,
  category: "productivity",
  creator: SITE_NAME,
  publisher: SITE_NAME,
  robots: IS_STAGING
    ? { index: false, follow: false, nocache: true }
    : { index: true, follow: true },
  icons: {
    icon: [
      { url: "/icon-192.png?v=mark-3", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png?v=mark-3", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-icon.png",
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: "Orlon | AI for Chat, Research, Code & Creativity",
    description:
      "Research with sources, write, code, generate images, build in 3D, and find opportunities in one app.",
    images: [
      {
        url: SOCIAL_IMAGE,
        width: 1200,
        height: 630,
        alt: "Think above and beyond. AI for chat, research, code and creativity.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Orlon | AI for Chat, Research, Code & Creativity",
    description:
      "Research with sources, write, code, generate images, build in 3D, and find opportunities in one app.",
    images: [SOCIAL_IMAGE],
  },
  formatDetection: { telephone: false },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
}

/** Guest preferences mirrored into a cookie by the preferences provider.
 * The cookie is untrusted input: rebuild the object field by field (same
 * sanitization as the API format) instead of spreading whatever JSON came
 * back — a wrong-shaped value like `hiddenModels: 123` would otherwise
 * reach the provider and throw during render. */
function guestPreferences(raw: string | undefined): UserPreferences {
  if (!raw) return defaultPreferences
  try {
    const value = JSON.parse(decodeURIComponent(raw)) as Record<
      string,
      unknown
    > | null
    if (!value || typeof value !== "object" || Array.isArray(value))
      return defaultPreferences
    return {
      layout: value.layout === "sidebar" ? "sidebar" : "fullscreen",
      promptSuggestions:
        typeof value.promptSuggestions === "boolean"
          ? value.promptSuggestions
          : true,
      showToolInvocations:
        typeof value.showToolInvocations === "boolean"
          ? value.showToolInvocations
          : true,
      showConversationPreviews:
        typeof value.showConversationPreviews === "boolean"
          ? value.showConversationPreviews
          : true,
      dismissKeyboardAfterSend: value.dismissKeyboardAfterSend !== false,
      multiModelEnabled:
        typeof value.multiModelEnabled === "boolean"
          ? value.multiModelEnabled
          : false,
      hiddenModels: Array.isArray(value.hiddenModels)
        ? value.hiddenModels.filter((m): m is string => typeof m === "string")
        : [],
      ...(isThemeId(value.theme) ? { theme: value.theme } : {}),
      ...(isAccentId(value.accent) ? { accent: value.accent } : {}),
    }
  } catch {
    return defaultPreferences
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const requestHeaders = await headers()

  // Public reading pages do not use the account, chat or project stores. A
  // small shell keeps their HTML free of personal data and lets the edge cache
  // it safely; the chat shell still resolves the account before its first
  // paint.
  if (requestHeaders.get("x-orlon-public") === "1") {
    return (
      <html lang="en" suppressHydrationWarning>
        <body
          className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
        >
          {/* Reading pages come from a shared cache, so their HTML cannot hold
              one person's appearance. This applies the theme and accent this
              device chose before the first paint instead, which keeps the
              document personal without making it uncacheable. There is no
              theme control on these pages, so nothing else needs to run. */}
          <Script
            id="orlon-public-appearance"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: publicAppearanceScript() }}
          />
          {children}
        </body>
      </html>
    )
  }

  // Resolve the Orlon account before the first paint so signed-out controls
  // never flash while a session is restored. The token never leaves the server.
  const [userProfile, session] = await Promise.all([
    getUserProfile(),
    getSession(
      new Request("http://orlon.local/", {
        headers: { cookie: requestHeaders.get("cookie") ?? "" },
      })
    ),
  ])
  const initialAccount: OrlonAccountState =
    session.state === "signedIn" || session.state === "pending"
      ? { state: session.state, user: session.user }
      : { state: session.state }
  const accountId =
    session.state === "signedIn" || session.state === "pending"
      ? String(session.user.created ?? session.user.username)
      : null
  // Appearance travels with the account. Reading it here means a second
  // device paints the same theme and accent on its first frame, not after
  // hydration.
  // It loads beside the profile: neither needs the other's answer.
  const themeLoading = accountId
    ? getAccountTheme(accountId).catch(() => null)
    : Promise.resolve(null)
  let initialProfile: OrlonProfile | null = null
  if (session.state === "signedIn") {
    try {
      const reply = await apiFetch("/v1/auth/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ get: true }),
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      })
      if (reply.ok) {
        const data = (await reply.json().catch(() => null)) as Record<string, unknown> | null
        if (data && typeof data === "object") {
          const image =
            typeof data.image === "string" && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data.image)
              ? data.image
              : typeof data.googleImage === "string" && data.googleImage.startsWith("https://")
                ? data.googleImage
                : session.user.image ?? null
          initialProfile = {
            name: typeof data.name === "string" && data.name.trim() ? data.name.slice(0, 24) : session.user.name,
            color: typeof data.color === "string" && /^#[0-9a-fA-F]{6}$/.test(data.color) ? data.color : null,
            image,
          }
        }
      }
    } catch {
      // fall back to client profile fetch + local cache
    }
  }
  const accountTheme = await themeLoading
  // The sidebar cookie is written on every toggle; fall back to the saved
  // layout preference so the first server render already has the right width.
  const cookieStore = await cookies()
  const initialDevicePrefs = parseDevicePrefsCookie(
    cookieStore.get(DEVICE_PREFS_COOKIE)?.value
  )
  const termsAccepted = hasCurrentTerms(cookieStore.get(TERMS_COOKIE)?.value)
  // A new person starts with the sidebar collapsed: the chat gets the full
  // width, and the rail is one tap away. Only an explicit earlier choice opens
  // it, either from this device's cookie or from the saved layout preference.
  const sidebarCookie = cookieStore.get("sidebar_state")?.value
  const sidebarDefaultOpen = sidebarCookie
    ? sidebarCookie === "true"
    : userProfile?.preferences?.layout === "sidebar"
  const guestCookie = cookieStore.get(PREFERENCES_COOKIE)?.value
  const guestPrefs = guestCookie ? guestPreferences(guestCookie) : null
  const signedInProfile = Boolean(userProfile && !userProfile.anonymous)
  const savedTheme =
    accountTheme?.theme ??
    (signedInProfile ? userProfile?.preferences?.theme : guestPrefs?.theme)
  const savedAccent =
    accountTheme?.accent ??
    (signedInProfile ? userProfile?.preferences?.accent : guestPrefs?.accent)
  const initialTheme = isThemeId(savedTheme) ? savedTheme : null
  const initialAccent = isAccentId(savedAccent) ? savedAccent : null
  // Once a signed-in preference exists, keep it in a per-account key: a new
  // device has no stale local theme and a different account cannot inherit it.
  // Before the first synced choice, leave the existing shared key alone so an
  // older local theme is not reset.
  const appearanceId = accountId ?? (signedInProfile ? userProfile?.id : null)
  const themeStorageKey =
    appearanceId && initialTheme
      ? getThemeStorageKey(appearanceId, false)
      : THEME_STORAGE_KEY
  const themeSeed =
    appearanceId && initialTheme
      ? themeSeedScript(themeStorageKey, initialTheme)
      : null

  return (
    <html
      lang="en"
      className={
        initialTheme && initialTheme !== "system" ? initialTheme : undefined
      }
      data-accent={initialAccent ?? undefined}
      suppressHydrationWarning
    >
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
      >
        <Script
          id="orlon-legacy-preferences"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{
var oldTheme=localStorage.getItem("orlon-theme");
var valid=${JSON.stringify(THEME_IDS)};
if(!localStorage.getItem("theme")&&oldTheme&&valid.indexOf(oldTheme)>=0)localStorage.setItem("theme",oldTheme);
if(!localStorage.getItem("user-preferences")){
var side=localStorage.getItem("orlon-sidebar");
if(side)localStorage.setItem("preferred-layout",side==="open"?"sidebar":"fullscreen");
}
var root=document.documentElement,size=localStorage.getItem("orlon:text-size");
if(size==="large"||size==="larger")root.dataset.textSize=size;
if(localStorage.getItem("orlon:reduce-motion")==="on")root.dataset.reduceMotion="on";
}catch(e){}})();${devicePrefsSeedScript()}`,
          }}
        />
        {themeSeed && (
          <Script
            id="orlon-theme-seed"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: themeSeed }}
          />
        )}
        {!initialTheme && (
          <Script
            id="orlon-public-appearance"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: publicAppearanceScript() }}
          />
        )}
        <TanstackQueryProvider>
          <DevicePreferencesProvider initial={initialDevicePrefs}>
            <LayoutClient />
          <UserProvider initialUser={userProfile}>
            <ModelProvider>
              <TermsProvider initialAccepted={termsAccepted}>
                <OrlonAccountProvider
                  initialAccount={initialAccount}
                  initialProfile={initialProfile}
                >
                  <OrlonMfaChallenge />
                  <ChatsProvider userId={userProfile?.id}>
                    <ProjectsProvider>
                      <ChatSessionProvider>
                        <UserPreferencesProvider
                          userId={userProfile?.id}
                          initialPreferences={
                            userProfile && !userProfile.anonymous
                              ? userProfile.preferences
                              : guestPreferences(guestCookie)
                          }
                        >
                          <TooltipProvider
                            delayDuration={200}
                            skipDelayDuration={500}
                          >
                            <ThemeProvider
                              attribute="class"
                              defaultTheme={initialTheme ?? DEFAULT_THEME}
                              storageKey={themeStorageKey}
                              themes={THEME_IDS.filter((id) => id !== "system")}
                              enableSystem
                              enableColorScheme={false}
                            >
                              <ThemeSync
                                syncedTheme={accountTheme?.theme ?? null}
                                syncedAccent={accountTheme?.accent ?? null}
                              />
                              <SidebarProvider
                                defaultOpen={sidebarDefaultOpen}
                                style={
                                  {
                                    "--sidebar-width": "240px",
                                    "--sidebar-rail-width": "54px",
                                  } as CSSProperties
                                }
                              >
                                <Toaster position="top-center" />
                                <MotionProvider>{children}</MotionProvider>
                              </SidebarProvider>
                            </ThemeProvider>
                          </TooltipProvider>
                        </UserPreferencesProvider>
                      </ChatSessionProvider>
                    </ProjectsProvider>
                  </ChatsProvider>
                </OrlonAccountProvider>
              </TermsProvider>
            </ModelProvider>
          </UserProvider>
          </DevicePreferencesProvider>
        </TanstackQueryProvider>
      </body>
    </html>
  )
}
