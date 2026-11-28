# Orlon V3 progress

Experimental frontend in `~/orlon-new` (Zola, Next.js 16). Nothing here is deployed.
Checkpoints are local refs: `refs/heads/checkpoint/latest-2026-11-24`.

## Done

### Create 3D fits any screen size
- **Problem:** at about 1000px with the sidebar open, the fixed 380px side panel left the viewer about 344px wide. The floating toolbar overflowed both edges (Export clipped), and the camera didn't re-frame when the viewer shrank.
- **Fixes:**
  - The side panel shrinks toward 280px so the viewer keeps about 440px (`min(panel, max(280px, 100% - 440px))`).
  - The toolbar follows the viewer's own width (ResizeObserver): under 460px, zoom folds into More and Export becomes icon-only.
  - The workspace measures its own width: under 720px (for example, a mid-size window with the sidebar open) it stacks like the phone layout, with the viewer on top and the composer under it, and the controls float in the viewer.
  - The camera re-frames on resize unless the person moved it.
- **Verified:** at 1600, 1151, 980 and 820px (stacked). A sweep of the home, Discover, Projects, Saved, Create image, Community and chat pages at 1000 and 820px found nothing past the right edge.

### 3D generation quality upgrade
- **Audit:**
  - Generation happens in Orlon's API (`/v1/model3d`, Claude Haiku for draft and high) and the worker (`model3d-engine.js`). Both are production code and were not modified.
  - They already have a structured plan before parts, 15 data-only shape types (rounded box, lathe, vessel, bevelled extrude with holes, tube, metaball blob, loft, hull, gear…), mirror and repeat, attachment and floating-part repair, a fill-in pass for missing components, and a visual review mode.
  - The AI never writes code. That sandboxing is unchanged.
- **Regressions vs production found and fixed:**
  1. The new frontend never ran the visual self-review that the original app runs after every build.
  2. 3D builds sent the global chat thinking-effort setting, and in the 3D API reasoning shares the reply budget, so complex prompts came back with zero parts (`finish: length`) and reviews came back empty. Thinking is now low (Fast and Balanced) or at most medium (High).
  3. A failed first build dropped back to an empty home view with no message; its turn and error now stay.
- **Modes** (composer picker, remembered per device):
  - Fast: one draft pass.
  - Balanced (default): draft plus one self-review.
  - High quality: high build plus one self-review, using the high allowance.
- **Self-review** (`selfReview` in `create3d-view.tsx`):
  - Local geometry checks run first (`inspect()`): broken or non-finite geometry is hidden; floating, oversized and invisible parts and extreme thinness are described.
  - Then front, side and angled renders on grey (`reviewViews()`, as production does) plus the findings go to the worker's review mode once. Corrections are applied as the same version.
  - Skipped for models that can't read images. Bounded to one per build. A failed check keeps the build.
- **Materials** (`lib/create3d/materials.ts`):
  - Each finish's pattern yields a normal map (relief that survives GLB export) and a roughness map (gloss varies along grain, streaks and pores).
  - Presets:
    - glass: real transmission, IOR 1.5, thickness and tint (phones keep the classic transparent look);
    - painted metal (coloured bodies and casings): metallic base plus clearcoat;
    - bare metal: brushed anisotropy unless polished;
    - wood: thin satin clearcoat;
    - fabric and leather: sheen;
    - ceramic, plastic and marble: clearcoat;
    - stone, concrete, clay and rubber: matte with relief.
- **Presentation:**
  - Ambient occlusion (GTAO through an EffectComposer, desktop only, radius scaled to the model).
  - Studio thumbnails and auto-framing from the previous change.
- **Low-poly style:** "low poly" in the prompt gives fewer segments, flat shading, no relief and a coarse blob grid.
- **Export:** GLB keeps normal and roughness maps, sheen, clearcoat, transmission and volume, and anisotropy (verified on the armchair and house). OBJ and STL still work.
- **Live tests (Balanced unless noted, about 14 draft builds used):**
  - Armchair: good, review passed.
  - Sports car: crude; the review added the missing wheels (5 fixes), a bumper is still off.
  - Two-storey house: good, refractive glazing.
  - Gaming laptop: failed before the thinking fix, good after (RGB keys, logo, vents).
  - Desk fan: recognisable; blades poke out of the cage and the review missed it.
  - Cartoon cat: good.
  - Low-poly fox (Fast): faceted, no review.
- **Limits:**
  - The shape vocabulary and design prompt are upstream, so real boolean operations, new shape types or a stronger designer model need changes in Orlon's API.
  - One review pass doesn't catch everything.
  - GLB files are now about 2 to 3MB with embedded textures.
- **Ops note:** the local worker crashed when its source changed while three wrangler dev servers shared `.wrangler/tmp`; it was restarted.

### Image generation failing (diagnosed)
- **Cause:** Orlon's image API (`/v1/image`, production) answers every request with `503 image_capacity`, "Pictures are temporarily at capacity". The worker passes this on. It is not a bug in this frontend, and the capacity limit isn't something this project should get around.
- **Frontend change:** the failed turn is now a calm card with "Try again" (same prompt, same attached picture), instead of a bare red line.
- **To fix generation itself:** Orlon's image service capacity or settings need attention on the backend.

### 3D thumbnails, instant strips, phone sidebar and 3D workspace
- **Studio thumbnails** (`thumbnail()` in `lib/create3d/engine.ts`):
  - Each thumbnail gets its own camera at a three-quarter view (slightly higher for flat models), with the model facing front.
  - The fit is calculated from the model's projected corners, so it fills a 4:3 card crop with margin. It is no longer whatever the viewer camera showed.
  - The grid and selection are hidden; the contact shadow is kept.
  - It sits on a soft studio backdrop at 384px, with exposure slightly lower so gloss doesn't blow out, and stays under Orlon's 80k thumbnail limit.
  - The render happens in a centred square of the canvas and is read back in the same task, so the viewer never flashes.
- **Capture timing and older models:**
  - The capture waits 1.4s for the parts' grow-in animation.
  - It is skipped if another model was opened meanwhile. This was a real bug: the car saved the cone's picture.
  - Models saved before this change re-capture once when opened (tracked in `localStorage`). All four existing models were refreshed.
- **Strips no longer pop in late** (`lib/query-snapshot.ts`):
  - The last good "Your models", "Your images" and Community first page are kept in the local `sync` store (cleared on sign-out) and shown as `placeholderData` while fresh data loads.
  - Allowance numbers are never taken from the snapshot.
  - A first visit shows a placeholder row.
  - Measured: images visible about 0.55s after reload on both Create pages (was about 3s).
- **Phone sidebar:**
  - The sheet is a step darker in dark mode.
  - The search field, close button, New chat, tiles, Create panel and account card are raised layers (hairline edge, top highlight, soft shadow).
  - The bottom fade matches the new colour.
- **Phone 3D workspace:**
  - The model name, version picker, library and new-model buttons float in the viewer as glass controls.
  - The separate row under the viewer is gone, so the composer sits right under the model and the viewer is taller.
  - Errors show above the composer only when there is one.

### Chat through Orlon's pipeline: web search, sources, formatting
- **Why:** search only exists inside Orlon's own chat pipeline (the website's `/api/chat/stream`), which also meters each account's research allowance. The user chose to send all chat through it, like orlon.org.
- **How** (`app/api/chat/orlon-pipeline.ts`):
  - Calls the worker server-side with the person's session and device cookies, like the Discover proxy.
  - Turns Orlon's SSE events into the AI SDK stream: text as text; turn ids, activity, sources, listings and corrected final text as message annotations (`lib/orlon/chat-annotations.ts`). These are saved with the message.
  - **Conversation link:** Orlon keeps the conversation. Its id rides in the reply annotations, which the client already sends back.
  - **Keeping Orlon's copy in step:** before each send, Orlon's copy is compared with the local history and rewound (`/truncate`) after a retry or an edit.
  - **Older local chats:** a chat Orlon never saw sends its earlier turns as context.
  - **Instructions:** the person's and the project's go in Orlon's `instructions` field. The prompt improver keeps the old `/v1/chat` path (`rawSystem`).
- **Thin answers redo themselves:**
  - When a searched answer says it couldn't find or confirm what was asked (`lib/orlon/thin-answer.ts`), the route removes it from Orlon's copy and asks again at Research depth.
  - The app hides the thin text (`orlon-escalate` with a text offset). This happens at most once, and never after Research or Deep Research.
- **Deep Research:** Orlon's 409 `deep_research_confirmation` becomes a toast offering "Run Deep Research". It never starts unasked.
- **No search buttons:** search is automatic, and the globe button was removed per the user.
- **Search UI** (`app/components/chat/search-activity.tsx`):
  - **While working:** one status line ("Searching the web" with a turning-globe animation, "Reading sec.gov", "Writing the answer", "Thinking").
  - **Afterwards:** "Searched the web · N sources", which expands to the steps.
  - **Sources:** cards under the answer (swipeable on phones; "All N" lists every source). Site marks are local letter tiles, with no third-party favicon requests.
  - **Citations:** `[n]` becomes a numbered chip with a hover preview. `【source 1】` and `【1†L3】` are normalised, and `word[1]` links too.
- **Smart UI leak fix:** a spec fenced as ```json (starting `"v":1` with a known type) renders natively (`isUiBlock`). Ordinary JSON stays code.
- **Reply formatting:** `.orlon-answer` in `globals.css`:
  - stepped headings, with the first element flush (this removed the gap under the search line);
  - tighter lists with muted markers;
  - quotes as asides;
  - calmer rules.
- **Fixes:**
  - "Thinking" shows instead of a blank space before the first words.
  - An empty reply says so, with "Try again".
  - Deleting a chat from the sidebar or history cleared the open chat's messages instead of the deleted one's (a likely source of earlier "nothing saved" chats). Fixed.
  - Deleting also removes Orlon's copy (`app/api/orlon/conversations/[id]`, same-origin and CSRF checked).
- **Reload flash:** reloading a chat briefly showed "Nothing saved in this chat", because stored messages load one render before the conversation gets them. It now waits quietly until they're handed over.
- **Tune Discover:**
  - a compact header with the icon beside the title;
  - settings-style grouped cards (About you, What to show, Where and pay, Eligibility);
  - shorter placeholders that fit;
  - a goal box that grows with its text, with the counter outside it;
  - a full-width Save on phones.
- **Header buttons:** the new-chat and menu icons were dimmed (muted tone); both are now the same brighter tone.
- **Phone sidebar:** New chat stays a full-width row. Discover, Saved, Projects and Create are one row of tiles; Create opens its tools under the row. Roughly twice as many chats are visible.
- **Verified live:**
  - The Q3 2025 Alphabet question searched, read the SEC filing and earnings PDF, and answered $102.3 billion with a citation.
  - The follow-up continued the same Orlon conversation.
  - "Hello" streamed in 2.5s.
  - Mocked streams checked the status line, sources, chips, escalation hiding and formatting.
  - Tests: 81 passing.
- **Limits:**
  - Research quality is the production worker's, which this project doesn't modify.
  - The auto-retry is not yet confirmed live on a thin answer.
  - Guests get Orlon's 3-saved-chat limit.
  - No local checkpoint: the user chose to skip checkpoints from here on.

### Phone layouts for Smart UI cards and chat
Phones get their own layouts, not shrunken desktop ones (breakpoint `sm`, 640px; desktop is unchanged and was re-checked).
- **Flow:** a numbered vertical stepper; parallel stages are grouped under "At the same time".
- **Compare (3+ options):** swipeable option cards with page dots; each card shows every row with best-value checks, plus pros and cons. Two options keep the side-by-side table.
- **Palette:** one colour strip, then a row per colour (tap to copy the hex).
- **Draft:** a thumb-sized action bar under the text (Copy, Edit, Ask for changes, Save).
- **Calculator:**
  - full-width term picker;
  - results side by side;
  - larger slider thumb on touch screens (`@media (pointer: coarse)` in `globals.css`).
- **Donut chart:** smaller ring, so the legend fits without truncating.
- **Choices, quiz, follow-ups and checklist:** rows at least 44 to 48px tall. Continue is full width. Follow-ups become tappable rows.
- **Listings in chat:** a swipeable row with page dots (80% cards), instead of six stacked cards.
- **Chat:**
  - messages use 16px side padding on phones (was 24);
  - reply actions are 36px tap targets;
  - markdown tables sit in a rounded frame that scrolls sideways, with the first column pinned and cells that no longer squeeze into three lines.
- **Verified** in the browser at 375px with a mocked reply of every card, and with a real stored listings chat. Swipe position updates the dots. No horizontal page overflow. Test chats were removed afterwards.
- **Not verified on a physical phone:** swipe feel and slider grab size.

### Projects (saved on this device)
- **What people can do:**
  - create a project with a name and optional instructions;
  - move any chat into one from the chat's menu ("Move to project", or "Move or remove…" when it is already in one), including creating a new project right there;
  - start a new chat in a project;
  - edit or delete a project. Deleting keeps its chats; they go back to the main list.
- **Storage:** no backend change and no database upgrade.
  - Projects are one row (`local-projects`) in the existing IndexedDB `sync` store, cleared with chats on sign-out.
  - A chat's project is its existing `project_id` field.
  - `lib/projects/model.ts` validates whatever is read back; `lib/projects/provider.tsx` is mounted in `app/layout.tsx` inside `ChatsProvider`.
- **Instructions reach the model:**
  - The chat sends `project: {name, instructions}` with every message (`use-chat-core` body).
  - `app/api/chat/route.ts` validates it (`projectOf`) and passes it to both model paths.
  - `buildSystemPrompt` adds a `project` module to the per-turn part only, so the cached standing prompt is unchanged.
- **UI:**
  - `/projects`: cards with chat count, last change and instructions preview, plus edit/delete.
  - `/p/[id]`: header, a "New chat in …" entry (to `/?project=id`), an instructions card, and the chat list.
  - Move picker: `app/components/projects/move-to-project.tsx`, a dialog on desktop and a bottom sheet on phones.
  - Header pill: "New chat in X" (with a way out) while starting one, or the project name inside one of its chats, linking back (`project-pill.tsx`).
  - Sidebar: a Projects group above Pinned, highlighted for the open project or one of its chats.
- **Verified in the browser (desktop and phone):**
  - create a project with instructions;
  - start a chat from it: the request carried the project's name and instructions, and the chat landed in the project;
  - move an existing chat in, then remove it;
  - reload keeps everything;
  - delete the project returns to /projects and keeps its chats.
  - Test data was removed afterwards; the user's cover-letter chat is back as it was (pinned, no project).
- **Tests:** `tests/projects.test.mjs`, plus the project module in `tests/system-prompt.test.mjs` (76 passing).
- **Limits:**
  - Projects do not sync between devices.
  - A pinned chat moved into a project leaves the Pinned list (existing behaviour: Pinned shows loose chats only).
  - File attachments for projects are not built.

### Real listings in chat, Smart UI card pass, dialog close fix
- **Real Discover listings in chat:** when a message is looking for opportunities (`wantsListings` in `lib/prompt/build.ts`), `app/api/chat/orlon.ts` asks Discover's own search (`findListings` in `lib/orlon/discover-server.ts`, with the person's cookies and a 7s timeout). The numbered facts go to the model (`DISCOVER_LISTINGS` module, or `DISCOVER_NONE` when nothing matches) and the listings travel as a message annotation.
  - `app/components/chat/discover-listings.tsx` renders them under the answer, numbered like the reply's [1], [2], revealed only after the answer finishes, and placed before follow-ups.
  - Relevance: the query is reduced to keywords (`searchTerms`) and filtered to the category the person named (`categoryOf`). Verified: a hackathon request returns six real hackathons.
- **Dialog close ghost (fixed):** closing a listing left an empty dialog shell for a moment.
  - `OpportunityDetail` now keeps the last listing while it animates out.
  - All overlays (`dialog`, `alert-dialog`, `sheet`, `drawer`) hold their closed frame (`fill-mode-forwards`) and stop taking clicks while closing.
  - Measured: desktop dialog gone and page clickable at about 245ms; phone drawer slides out in about 560ms with its content intact. The earlier 0.9s frames were first-open compiles in dev.
- **Chats that would not render:** a chat with no saved messages now shows a "Nothing saved in this chat" state instead of a blank page. The save that could write to the wrong chat id is guarded, and the rail Search button mounts client-only (no hydration mismatch). Verified: all 11 local chats render.
- **Smart UI cards** (`app/components/orlon-ui/`):
  - **Charts:** calm series colours (ink plus muted hues) instead of saturated blue; single-series bars are muted with the peak emphasised; the caption names the highest point; the chart lays out at its real width, so axis text stays readable on phones; "80k" not "80 k".
  - **Calculator:** in-app slider (`.orlon-range` in `globals.css`) with a filled track; results in a tinted panel with large figures.
  - **Checklist:** visible progress bar; "All done" when complete.
  - **Flow:** tinted stages, arrow connectors, and drawn fork/join lines for parallel steps.
  - **Stats:** tiles; an odd last tile spans the row on phones.
  - **Compare:** currency units lead ("$1,099"); the picked option's column is highlighted with an "Orlon's pick" badge ("Pick" on phones); best values get a check (no winner on ties); pros and cons get + / − marks; two options fit a phone without sideways scroll.
  - **Timeline:** visible line, latest event emphasised.
  - **Quiz:** lettered options; right/wrong marks; "Correct." or "Not quite." with the explanation.
  - **Picks:** ranked rows with price and a Visit pill. **Palette:** columns follow the colour count; roles shown.
  - Checked in a mocked chat on desktop, phone width, dark and light.

### Personalised Discover, AI exposure, Create homes, sidebar parity
- **Personalised "For you"** (no backend changes): the Discover proxy now allows `GET`/`PUT`/`DELETE /api/discover/preferences`. It requires sign-in, and writes are checked for same-origin plus the CSRF token.
  - `lib/orlon/discover.ts` gains `DiscoverPrefs`, `preferences()`, `savePreferences()` and `clearPreferences()`.
  - `app/discover/tune-discover.tsx` is the Tune Discover sheet (a dialog on desktop, a bottom sheet on phones). It covers interests, skills and goals, categories, experience, education, remote/region, minimum pay, free-only, age band, pause and clear. Fields it doesn't edit are kept.
  - The home shows a "Make Discover yours" card until "For you" is personalised. After that, the shelf gets a Personalised badge and a Tune button.
  - **Verified:** the profile loads, and saving it back unchanged returns 200. Tag input bug fixed (a comma list was losing all but its last tag).
- **AI exposure estimate** (`app/api/discover/ai-exposure`, `lib/orlon/ai-exposure.ts`, `app/discover/ai-exposure-card.tsx`): an on-demand estimate for jobs and internships only.
  - The server fetches the listing itself (only the ID is accepted) and calls the normal Orlon chat path, so the person's session, plan and limits apply.
  - The model's JSON is validated and clamped, the level comes from the score, and summaries are trimmed at sentence ends. One estimate per listing is cached for a day.
  - It's labelled as Orlon's estimate, not a prediction.
  - **Verified live:** one estimate came back for "Program Analyst" at 60%, moderate. Tests: `tests/ai-exposure.test.mjs`.
  - The one-shot model helpers moved to `lib/orlon/one-shot.ts`, shared with the prompt improver.
- **Listing details redesign:**
  - a large logo, title, and a deadline pill that turns amber within 7 days
  - Apply as the primary action; Ask Orlon and Help me apply as secondary; an animated save toggle
  - facts as icon tiles, requirements with checks, and a staggered reveal
- **Create homes:**
  - The "+" opens chat's own menu (`ButtonPlusMenu` with `imagesOnly`, `single` and `disabled`): Upload a picture, Take photo on phones, and Improve prompt (shared `use-improve-prompt.ts`).
  - The duplicate header buttons are removed.
  - On phones the greeting is centred, with one swipeable row above the suggestions and composer: community images on Create image (`CommunityStrip variant="row"`), and your models on Create 3D (`models-strip.tsx`). On desktop, the grid sits under the composer.
- **Sidebar parity:**
  - The rail is now 58px wide and uses exactly the expanded rows' geometry. Measured: every icon centre, the logo, the New chat surface and the account avatar sit on the same pixels collapsed and expanded.
  - The rail also gains Search.
- **Icons:** the generic sparkle icons in the new UI were replaced (Discover compass, check, gauge, or no icon).


### Fullscreen Settings (desktop and mobile)
- **Shell:** `app/components/layout/settings/settings-trigger.tsx` is a full-screen modal on every device. It traps focus, closes on Esc, is sized to the visible viewport from `lib/viewport.ts`, and follows the same keyboard rules as the sheets.
- **Desktop** (`SettingsDesktop`): a left column on the sidebar surface with the account card and grouped sections (Preferences, Account), using a sliding selection highlight. A centred reading column shows a large title, a description and the panel. Only the content animates.
- **Mobile** (`SettingsMobile`): a native settings list with the account card and grouped rows (icon tiles, chevrons). Each section slides in with a back button.
- **Sidebar default:** the "Settings" menu item now opens the Settings home. "My account" and "Manage subscription" still go straight to their sections.
- **Shared building blocks** (`account/shared.tsx`): `Group` (a small label over an inset card with hairline-divided rows, staggered rise-in) and `Row`.
- **Sections:**
  - *Account:* a profile card (large avatar with a camera badge and upload spinner, name, `@username`, plan badge). The display name edits in place with a Save/Cancel bar that slides open. Details rows show the verified pill, and there is a Sign out row. The guest view is a sign-in card.
  - *General:* toggles in grouped cards, and the whole row is tappable.
  - *Appearance:* themed miniature previews (System is split light/dark), with a sliding selection ring and a check that pops in.
  - *Subscription:* a current-plan card with status pill, price and catalog perks (real data only), plus a Billing group and actions.
  - *Usage:* animated meters that tint amber at 70% and red at 90%, an inline confirmation for banked resets, and a compare-plans row.
- **Verified in the browser** on desktop (1280×800) and mobile (375×812): every section renders, there's no horizontal overflow, and there are no console errors. The production build was not run, to avoid restarting the live dev server.


### Mobile keyboard and viewport (shared architecture)
- **`lib/viewport.ts`** (installed once, in `app/layout-client.tsx`): it reads the visible viewport through the Visual Viewport API and writes `--app-height` and `--app-top` on `<html>`.
  - **App shell:** `LayoutApp` is pinned to those values, so the composer sits directly above the keyboard. The pages inside use `h-full` / `min-h-full` instead of their own `dvh` heights.
  - **No double compensation:** Android Chromium browsers (Chrome, Brave, Samsung Internet) also resize through the existing `interactive-widget=resizes-content` viewport setting. iOS pans instead, and `--app-top` follows it. No keyboard offset is added anywhere, so the adjustment never happens twice.
  - **Pinch-zoom** never resizes the app.
- **Keyboard state** is the `data-keyboard="open"` attribute on `<html>`, driven by a pure, tested state machine:
  - set on focus, before the keyboard animates
  - kept through partial resizes while the keyboard is opening
  - cleared by the Android back gesture (the field stays focused but the viewport grows back)
  - set again when the still-focused field is tapped

  There are no timers and no hard-coded keyboard heights.
- **Greetings** (chat, project, Create image, Create 3D) hide instantly while the keyboard is up and fade back afterwards, so their re-centring is never visible. They don't animate on every resize.
- **Sheets** (`components/ui/drawer.tsx` for every bottom sheet, and `components/ui/sheet.tsx` for the sidebar):
  - Opening blurs the field behind before Radix records where to return focus, so the keyboard closes and nothing can be typed behind the sheet.
  - Nothing inside is auto-focused; the model search opens the keyboard only when tapped.
  - Closing never refocuses a text field on touch screens.
  - Applies to the model picker, Settings, the library, Discover filters and every other drawer.
- **Create image on mobile:** one scroll container.
  - The greeting comes first, then the community gallery (visible on the first screen).
  - The suggestions and composer are pinned to the bottom, like chat, using CSS `order`, so there's no second layout to flash.
  - A header fade sits over scrolled content.
  - Desktop is unchanged.
- **Header icons:** `HeaderAction` circles on phones now match the new-chat button (card surface, hairline border, soft shadow).
- **Create 3D home** on desktop is aligned to exactly the same greeting and composer height as Create image (both measured at 239px and 300px at 1280×800), so moving between the Create tabs doesn't jump.
- **Custom 404** (`app/not-found.tsx`, `app/components/layout/not-found-view.tsx`): inside the app shell, with a large faint "404" behind the shared empty state and buttons for a new chat and Discover. It returns HTTP 404.

### Dev server refresh loop (fixed)
- **Symptom:** the app reloaded endlessly in the browser (thousands of reloads, and the tab's renderer crashed).
- **Cause:** not app code. My production-build check temporarily edited and then restored `next.config.ts`, which made `next dev` restart twice within seconds mid-compile. Afterwards it recompiled on every browser connection, and each recompile reloaded the page.
- **Fix:** one clean self-restart of `next dev`, by updating `next.config.ts`'s timestamp with the content unchanged. After that there was one page load, and the page stayed stable.
- **Prevention:** build checks will no longer edit `next.config.ts` or build inside the live folder while `next dev` is running.

### Bug audit (rapid interactions), verified in the browser
- **Menus:** 6 rapid model-picker toggles and 5 account-menu toggles left no stuck `pointer-events`, no orphaned overlays, and states matching the click count.
- **Switching conversations:** 8 to 24 rapid switches gave no reload, and the URL ended on the last chat clicked. Across 449 frames on the final chat, there were 0 frames showing another chat's messages.
  - An apparent full reload turned out to be a test artifact: the script was clicking anchors React had already replaced. Fresh element lookups showed no reload.
- **Settings:** 9 rapid category switches kept the dialog at one size and position (640px at 80px) and ended on the last tab clicked.
- **Sidebar:** 5 rapid collapse/expand toggles ended collapsed. Animations reverse smoothly mid-flight.
- **Theme change** with a menu open restyles the menu immediately.
- **Attachments:** adding 3 files grows the composer smoothly (98px to 159px) with no clipped content.
- **No confirmed defects were found** in these flows, so no fixes were needed there.

### Verification: automated browser vs physical devices
- **Automated, in the browser pane with touch emulation:**
  - Focusing the composer sets the keyboard state and hides the greeting.
  - Shrinking the viewport to 470px (simulated keyboard) resizes the app to 470px, keeps the composer at the bottom and leaves the page unscrolled.
  - Restoring it with the field still focused (simulated back gesture) clears the state and brings the greeting back.
  - Opening the model picker blurs the composer, focuses the sheet rather than its search field and keeps the draft. Closing it does not refocus the composer.
- **Unit tests:** `tests/viewport.test.mjs` has 7 tests covering the keyboard state machine.
- **Not verified on physical devices:** nothing was checked on a real phone (Android Brave/Chrome, Samsung Internet, iOS Safari, installed PWAs). The emulator can't show a real keyboard, the Android back gesture or toolbar resizing, so those still need a check on a phone.

### Mobile sidebar refinement
- Drawer width `min(84vw, 22rem)` (was 86vw) with left safe-area padding (`components/ui/sidebar.tsx`).
- Left-edge swipe-right opens the drawer (`useEdgeSwipeOpen` in `components/ui/use-drawer-swipe.ts`, 20px `touch-pan-y` strip in `app-sidebar.tsx`). Opens on distance or fling; it does not track the finger during the opening.
- Create children indented one step on phones (`max-md:pl-7`); rows stay 48px.
- Verified at 390px: edge swipe opens, Close button closes, Guest footer visible, search not auto-focused.
- Not yet verified: 320/360/430 widths, rapid open/close, Light/AMOLED themes, authenticated footer, pinned rows, context-menu anchoring.

### Streaming and rendering
- `lib/message-format.ts`: math normalisation, currency protection, citations, and a streaming tail stabiliser that holds unfinished Markdown, LaTeX and fences, so raw syntax never flashes.
- `components/prompt-kit/code-block.tsx`: Shiki tokens, copy / download / wrap, long-code collapse. `markdown.tsx` is a client module, with blocks memoised so finished blocks never remount.

### Smart UI (Intelligent UI)
- **Schema:** `lib/orlon-ui/schema.ts` validates every type (chart, calculator, steps, flow, stats, compare, timeline, quiz, choices, palette, draft, picks, followups) and clamps fields. Links must be http(s) and colours 6-digit hex.
- **Formula:** `lib/orlon-ui/formula.ts` is a safe arithmetic evaluator (whitelisted functions, input ids only). Model JS is never run.
- **Streaming:** while a block streams, `app/components/orlon-ui/orlon-ui-block.tsx` shows a type-aware, height-reserved placeholder; the payload is never displayed. Invalid blocks fall back to plain text pulled from their strings, or nothing, never JSON.
- **Choices:** single choice auto-sends as the person's next message. Multi-select waits for Continue.
- **Follow-ups:** they send on click and show only on the newest finished answer.
- **Sending:** `lib/orlon-ui/actions.ts` is the boundary. `submitToChat` uses a synchronous in-flight lock (no double sends) and goes through `handleSuggestion`, so limits, auth and the model choice all apply. The composer draft is never touched. `composeInChat` appends after an existing draft.
- **State:** `lib/orlon-ui/scope.tsx` passes the next user message down, so a chosen answer stays marked after reload, with no storage and no resend. Checklist ticks are per device (localStorage, keyed by spec hash).

### System prompt
- `lib/prompt/{modules,build}.ts` split the prompt into two parts:
  - **Standing** (core behaviour and formatting): identical for everyone, so providers can cache it.
  - **Per turn:** the person's instructions, the date in their time zone, and only the relevant modules (research when search is really on, attachments, Discover, images, and only the matching Smart UI specs). Maths and code never get checklist or flow specs. Follow-ups are offered only on substantive turns.
- **Wiring:** used by `app/api/chat/orlon.ts`, as two system messages like Orlon's own web app, and by the local provider path in `route.ts`. The prompt improver uses `rawSystem`.
- **Tokens:** before, about 793 per turn, every turn. After, 440 to 650, with 428 of that cacheable.
- **Live check, 3 models:** no em dashes; valid chart, calculator and draft JSON; correct math delimiters. A maths prompt no longer gets a checklist.

### Pages
- `/saved` lists real Discover saves (worker `/saved`), with category and sort pills, animated removal, and an empty / sign-in state.
- `/projects` has an honest unavailable state (projects need Supabase) with feature tiles, plus a card grid when enabled.
- Both use the shared `app/components/layout/empty-state.tsx`.

### Fixes
- **First-send flicker:** the optimistic message was removed before `useChat` added the real one, so the list was briefly empty and the greeting flashed back. Now: remove, then await `handleSubmit`, and the greeting is hidden while a send is in flight.
- **Duplicate message ids:**
  - Cause: `syncRecentMessages` reconciled against the local cache (one turn stale) when Supabase was off, stamping the previous reply's id onto the new one. This caused React key errors and wrong Smart UI state.
  - Fix: it is now skipped without Supabase, and cached chats are de-duplicated on load.
- **Sidebar and global scrollbars:** thinner and softer (Radix `ScrollArea` and native).
- Sign-in CSRF decoding, blank chats after refresh, and a Shiki crash (from earlier phases).

## Verification (latest)
- `tsc` clean, except the other editor's `app/auth/callback/route.ts` `safeNext` error.
- `eslint`: 0 errors.
- `npm run test:security`: 57 passing.
- `next build`: passes (run with a temporary `distDir`, config restored).
- **Browser, mocked streams with 1 to 5 character chunks:**
  - zero raw syntax leaks
  - choices auto-send once under a triple click
  - multi-select sends "Auth and Search" once
  - follow-ups send once
  - the draft is preserved
  - after reload, choices stay selected and locked
  - first send: the greeting fades once, and the composer moves without jumps

## Remaining
- **Layering brief:**
  - central surface / elevation / z-index tokens
  - dialog and sheet consistency
  - AMOLED / Light / Dark checks
  - overlay stress tests
- **Create image and Create 3D homepage refinements**, from the user's screenshots.
- Delete local test chats created during verification (ask first).

## Known limitations
- No Mermaid (not installed). Flow diagrams use the native `flow` component.
- The Orlon `/v1/chat` route carries no web search, so research instructions are never sent there.
- Google sign-in is off in the backend (`webGoogle: false`).
- Models can still get arithmetic wrong in prose. The calculator widget computes deterministically.

---

<!-- Notes below were written by another session; kept verbatim. -->

# Community Images remix composer — progress

Scope: `app/create/image/create-image-view.tsx` and `app/components/chat-input/file-items.tsx`.

## Completed

- Reference image shown as a compact `ReferenceItem` card (thumbnail, "Reference image" / "Community Images", remove button, expandable preview).
- "Remix image" pill with a Lucide icon; placeholder "Describe what you'd like to change..." in remix mode.
- Removing the reference restores the standard composer.
- Failed send restores the prompt, reference, and picture so the user can retry.
- Browser data handling (`toDataUrl`): JPEGs under 1,000,000 bytes pass through unchanged. Other formats are flattened onto white (no black transparency) and scaled down until the decoded payload fits the limit.
- Verified in the browser with a stubbed endpoint (no paid generation):
  - Community JPEG remix sends byte-identical data (135,995 bytes).
  - Transparent PNG becomes white; red stays red.
  - 2400×1800 noise PNG is downscaled to 1536×1152 at 886,924 bytes.
- Backend mocked tests (`generateImage` with stubbed relay): direct JPEG and stored reference both set the edit payload with `edited: true`; text-only has no image and `edited: false`; invalid input returns 400 without calling the provider; a provider response without an image returns 502.
- `tsc --noEmit` clean; `npm run test:security` 16/16 pass; Prettier clean; ESLint 0 errors.

## Design decisions

- Remix sends the community image as a base64 `image` field, not `reference_id`. `reference_id` only resolves images in the user's own media store.
- Model selection is not exposed: the image API has no model parameter.
- Remix never falls back to text-to-image silently; `edited` is derived from whether an image was actually sent.

## Limitations

- No real edit has been run end to end. Provider edit support is shown only by earlier FLUX verification logs and the proxy contract. A live run would bill production.
- The live `proxy/src/image.js` is not on disk; the edit contract was taken from the patch script.
- Send and Add-picture buttons were rebuilt from compiled output; `app/create/image/` is untracked, so there is no original to diff against.
- One browser console error ("Fetch API cannot load data:…") appeared during probing. A clean reload shows no error, and no app code fetches a data URL. The source was not identified.
- `FileItem` keeps a pre-existing `set-state-in-effect` ESLint warning; rewriting it with `useMemo` would revoke the object URL under Strict Mode.
- `next build` was not run because it would overwrite the `.next` directory used by the live dev server.
- Desktop-width layout was not checked; the preview viewport stayed around 450–570px. Mobile and light/dark were checked.

## Create image homepage

- Greeting moved up: desktop top padding is `max(2.5rem, calc(43dvh - 105px))`, so the greeting plus composer and pills centre near 43% of the viewport height. The hero stays fixed when attachments or suggestion rows change.
- Community gallery shows two rows (6 cards) directly under the prompt. The bottom mask fade is removed. "Show more" sits in the flow under the grid; "Show less" folds it back.
- Tabs keep the `strip-tab` spring indicator. "Yours" is hidden for guests (`signedIn`); a guest who had Yours selected falls back to Popular.
- Card hover: a "Use prompt" / "Open" chip, caption and heart count appear over the image; the photo lifts slightly and scales. Motion honours `motion-reduce`.
- Suggestion pills get an opt-in `pillClassName` (lift and icon tint on hover). Chat and Create 3D keep their current look.
- Mobile unchanged: the community strip stays hidden below `md`.
- Verified in headless Chromium: desktop 1440×900, mobile 390×844, hover state, expand (page scrolls to ~1800px), no page errors. Typecheck, Prettier, ESLint (no new issues), `test:security` 16/16.
- Not run: `next build` (would overwrite `.next` used by the dev server on 3001).

## Create 3D workspace polish

### Completed
- Scrollbars split by engine in `app/globals.css` (WebKit/Blink pseudo-elements; Firefox `scrollbar-width`/`scrollbar-color`). `components/ui/scroll-area.tsx` thumb colour matched.
- Conversation panel width is remembered in `localStorage` (`create3d-panel-width`, clamped to 300–560px).
- Generation activity shows once. On desktop the conversation carries the status; the viewport pill is mobile-only.
- Empty first build shows a faint turning wireframe cube (`Viewport.setPlaceholder`). It lives outside the model group, so framing, export and thumbnails ignore it.
- Camera tools (zoom in/out, fit, reset view, wireframe) are disabled until a model has parts. Disabled buttons keep their size.
- Model name is the workspace heading (15px, semibold).
- Homepage quality control is a compact dropdown (Draft / High) using the existing `DropdownMenu`, replacing the sparkle toggle. The High option is disabled when the daily allowance is used up.

### Design decisions
- Only the existing Create 3D files and `lib/create3d/engine.ts` changed. The working tree has many unrelated edits, so nothing else was touched.
- Activity is not duplicated. The turn list stays the single desktop status, since fabricated or repeated progress would contradict the real event stream.

### Verification
- `tsc --noEmit` passes. ESLint reports no errors on the touched files (remaining warnings predate this work). Prettier applied. `test:security` 16/16.
- Headless Chromium on `/create/3d?fixture=1`: model renders and the toolbar is enabled with a model loaded. The disabled (no-model) state was not checked in the browser.

### Limitations
- Not verified live: the first-build placeholder and the signed-in quality dropdown. Both need a signed-in account and a billed generation, so they were kept out of this pass.
- The generated-model stop/restore path and mobile gestures were not re-tested in this pass.
- `next build` not run; it would overwrite `.next` used by the dev server on port 3001.

## Create image scroll architecture

### Completed
- Desktop split layout (`gallery-split` variant in `app/globals.css`: width ≥ 48rem and height ≥ 720px). The greeting, composer and suggestion pills stay put; the community gallery is the only scroller.
- The community heading and category selector stay fixed above the gallery. Show more/less sits in a fixed footer below the scroller.
- Opening Show more no longer scrolls the page. Show less scrolls the gallery to the top before folding.
- The gallery has a slim, theme-aware scrollbar (`.gallery-scroll`), `overscroll-behavior: contain`, and a stable gutter so the grid does not shift.
- Fallback: below 720px tall, or on mobile, the page scrolls naturally as before.

### Design decisions
- Vertical layout is unchanged: the approved greeting padding (`43dvh - 105px`) stays, so the composer lands where it did.
- The split is a CSS variant, not JS, so the intersection observer and close-to-top logic check computed `overflow-y` to pick the scroller.

### Verification
- Headless Chromium on `/create/image`, measured at 1440×900, 1920×1080, 1366×768, 1280×720, 1024×768, 768×1024, 1280×600 and 390×844.
- Wheel scrolling inside the gallery leaves the page at scrollTop 0 and does not chain past the end.
- Show more grows the list without moving the composer. Show less resets to the top.
- Growing the composer to six lines keeps the composer and pills anchored. The gallery shrinks and its top edge moves down by the growth amount.
- `tsc`, Prettier, ESLint (0 errors, none in `app/create/image`) and `test:security` (16/16) pass.

### Limitations
- Between 720px and about 800px tall, the visible gallery is short (about 160–180px, roughly one row).
- Composer growth moves the gallery header down (a reflow, not an animation).
- Attachments were not tested with real uploads; only text growth was exercised.
- Signed-in community data was not used; the gallery showed the public feed.
