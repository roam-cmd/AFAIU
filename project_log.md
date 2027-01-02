# Project Log

## 2026-12-04 — Monorepo Restructure, Rules Alignment & Offline Android MVP Scaffold
- **What changed:**
  - Reorganized workspace into industry-standard monorepo layout (`apps/mobile/`, `apps/api/`, `content/`).
  - Updated `.agents/rules/core-rules.md`, `mobile-android.md`, and `backend-api.md` for local-first standalone Android APK (`expo-sqlite` + Zod + AniUI + monochrome Kokonut UI "Background Paths" theme) with Phase 2 optional cloud sync (`apps/api/`).
  - Scaffolded Expo SDK 58 TypeScript app in `apps/mobile/`, initialized AniUI (`components/ui/`) with Uniwind, and configured pure monochrome black & white tokens (`global.css`, `app.json`).
  - Implemented strict Zod lesson schemas (`schemas/lesson.ts`), starter `content/logs.md` + bundled seed (`assets/seed/concepts.json`), sync-ready `expo-sqlite` repository (`db/conceptRepository.ts`), offline Markdown parser (`services/markdownParser.ts`), native SVG/Reanimated `BackgroundPaths` & `FlowDiagram`, all 5 interactive lesson block renderers (`LessonRenderer.tsx`), and phone-side JSON/Markdown import (`ImportLessonSheet.tsx`).
- **Verification:**
  - `cd apps/mobile && npx expo export --platform android` — passed (1431 modules bundled to Hermes `.hbc`).
  - `cd apps/mobile && npx tsc --noEmit` — passed with 0 errors.
- **Next steps:**
  - Drop your full `logs.md` into `content/logs.md` and add a build script to sync/validate `assets/seed/concepts.json`.
  - Test on Android Emulator or physical device (`cd apps/mobile && npm run android`) and refine any concepts via `--redo`.

## 2026-12-04 — Standardized `apps/mobile/src/` Layout
- **What changed:**
  - Moved `components/`, `db/`, `lib/`, `schemas/`, `services/`, and `types/` into `apps/mobile/src/` and added `screens/`, `theme/`, and `__tests__/` directories.
  - Updated `apps/mobile/tsconfig.json` (`@/* -> ./src/*`), `apps/mobile/.aniui.json` (`src/components/ui`, `src/lib/utils.ts`), `apps/mobile/src/db/conceptRepository.ts`, and `.agents/rules/mobile-android.md`.
- **Verification:**
  - `cd apps/mobile && npx tsc --noEmit` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (1431 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Add real notes to `content/logs.md` and preview on Android (`cd apps/mobile && npm run android`).

## 2026-12-04 — Screen Extraction, `logs.md` Sync Pipeline, APK Build Config & Unit Tests
- **What changed:**
  - Extracted `HomeScreen.tsx` (with offline search + category filters) and `LessonDetailScreen.tsx` into `apps/mobile/src/screens/` and simplified `apps/mobile/App.tsx`.
  - Added idempotent `content/logs.md` -> `assets/seed/concepts.json` sync script (`apps/mobile/scripts/sync-seed.mjs`) preserving `isCustomOverride` records and SHA-256 `sourceHash` tracking.
  - Added `apps/mobile/eas.json` configured with standalone Android `.apk` build profiles (`development`, `preview`).
  - Added unit test suite (`apps/mobile/src/__tests__/lessonPipeline.test.mts`) covering Zod seed pack invariants, malformed import rejection, and offline Markdown parsing; added `sync-seed`, `typecheck`, and `test` scripts in `apps/mobile/package.json`.
- **Verification:**
  - `cd apps/mobile && npm run sync-seed` — passed (3 concepts synced idempotently).
  - `cd apps/mobile && npm test` — passed (3/3 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (1433 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Paste your real engineering notes into `content/logs.md` and run `cd apps/mobile && npm run sync-seed`.
  - Preview on Android (`cd apps/mobile && npm run android`) or build a standalone `.apk` (`npx eas build -p android --profile preview`).

## 2026-12-04 — `expo-updates` Integration & Curated Tier 1 Seed Pack (13 Concepts)
- **What changed:**
  - Installed `expo-updates`, configured `"checkAutomatically": "NEVER"` and `"runtimeVersion": { "policy": "appVersion" }` in `apps/mobile/app.json`, and added EAS update channels (`development`, `preview`, `production`) in `apps/mobile/eas.json`.
  - Added Expo Go–safe OTA update service (`apps/mobile/src/services/appUpdates.ts`) and monochrome **"Update Available"** banner in `HomeScreen.tsx` / `App.tsx`.
  - Upgraded `apps/mobile/scripts/sync-seed.mjs` to parse `content/logs.md` by `## Tier X` and `### <num>. <Title>` (defaults to `--tier=1`; supports `--all` for Tiers 1–7).
  - Curated all 13 Tier 1 concepts in `apps/mobile/assets/seed/concepts.json` with tailored flow diagrams, terminal simulations, command builders, and predict-the-output checks anchored on `content/logs.md`; updated `conceptRepository.ts` to soft-delete obsolete non-override seed slugs on re-import.
- **Verification:**
  - `cd apps/mobile && npm run sync-seed` — passed (13 Tier 1 concepts synced with SHA-256 `sourceHash`es).
  - `cd apps/mobile && npm test` — passed (3/3 tests, including seed schema & edge/index invariants).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (1443 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Test on your phone via Expo Go QR code (`cd apps/mobile && npx expo start`).
  - Use `--redo <concept>` for any Tier 1 concept you want redesigned, or run `node scripts/sync-seed.mjs --all` when ready to pull in Tiers 2–7.
  - Before your first `eas build`, run `npx eas update:configure` to link your EAS project ID & update URL.

## 2026-12-04 — Generalized Multi-Topic App, User Sections, BYOK AI Suggester & Smart Paste Fix
- **What changed:**
  - Generalized app copy, schemas, and `buildLessonPromptTemplate(existingSections)` to support any subject (Cloud, Finance, Linux, etc.), treating `content/logs.md` strictly as personal optional seed data.
  - Added sync-ready `sections` table (`id`, `name`, `sort_order`, `updated_at`, `deleted_at`) in `apps/mobile/src/db/conceptRepository.ts` plus inline `+ Section` creation on `HomeScreen.tsx` and section selection / `+ New Section` inside `ImportLessonSheet.tsx`.
  - Installed `expo-secure-store`, added `apps/mobile/src/services/aiLessonService.ts` and `apps/mobile/src/screens/SettingsScreen.tsx` for optional BYOK Gemini API keys to auto-generate visual/interactive lessons and suggest existing vs. new sections.
  - Fixed ChatGPT paste issue: added `extractJsonObject()` (strips markdown code fences), added 1-tap **"Convert as Notes / Markdown Instead"** fallback when Markdown is pasted into JSON, and upgraded `markdownParser.ts` to cleanly handle full ChatGPT Markdown replies (auto-detect `#` title, strip `![...](...)` image links, distill into short `micro_cards`).
- **Verification:**
  - `cd apps/mobile && npm test` — passed (6/6 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (1447 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Reload Expo Go on your phone and test pasting your ChatGPT "Cloud" response in **Paste Notes** (with or without an AI key) and creating custom sections.

## 2026-12-04 — Grouped Heading Cards, Flow/Quiz Auto-Extraction, Flexible JSON Normalizer & Lesson Delete
- **What changed:**
  - Removed the 8-card truncation cap in `apps/mobile/src/services/markdownParser.ts`, unescaped Markdown punctuation (`1\.` -> `1.`), fixed tagline sentence/word trimming, and grouped bullet points under their actual headings via `MicroCard.bullets` rendered cleanly in `LessonRenderer.tsx`.
  - Added auto-extraction of arrow flows (`A -> B -> C` / `A → B → C`) into `flow_diagram` blocks and multiple-choice quizzes (`A)` / `B)` / `C)` + `Answer:`) into interactive `predict_output` blocks.
  - Added `normalizeFlexibleLessonJson()` in `apps/mobile/src/schemas/lesson.ts` (wired into `conceptRepository.ts` and `aiLessonService.ts`) to adapt varied AI JSON shapes (`topic`, `section`, `cards`, `diagram`, `quiz`, `questions`) into strict Zod contracts.
  - Added sync-ready `softDeleteConcept()` in `apps/mobile/src/db/conceptRepository.ts` and a confirmed **Delete Lesson** button in `LessonDetailScreen.tsx`.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (8/8 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (1447 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Reload Expo Go on your phone, delete the old "Cloud" test entry, and re-paste it to verify grouped bullets, flow diagrams, and interactive quizzes.

## 2026-12-04 — Rich ChatGPT Markdown Support: Native Tables, Vertical Diagrams, Flashcards & Inline Formatting
- **What changed:**
  - Added `comparison_table` and `flashcards` block schemas in `apps/mobile/src/schemas/lesson.ts`.
  - Added native `ComparisonTableView`, interactive tap-to-flip `FlashcardsView`, and inline `**bold**` / `` `code` `` `FormattedText` rendering in `apps/mobile/src/components/lessons/LessonRenderer.tsx`.
  - Upgraded `apps/mobile/src/services/markdownParser.ts` to extract Markdown `| ... |` tables into `comparison_table`, multi-line vertical ASCII diagrams (`↓` / `|`) inside code blocks into `flow_diagram`, `Term: Definition` pairs into auto-generated tap-to-flip `flashcards`, and bold/numbered ChatGPT quizzes into `predict_output`.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (9/9 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (1447 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Reload Expo Go on your phone and re-paste your ChatGPT "Cloud" reply into **Paste Notes** to test native tables, vertical flow diagrams, bold/code formatting, flashcards, and quizzes.

## 2026-12-04 — ChatGPT-Parity Native Visual Blocks (`step_timeline`, `architecture_card`, `quiz_card`) & `Paste Markdown` Tab
- **What changed:**
  - Renamed default import tab in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx` to **Paste Markdown**.
  - Added `step_timeline`, `architecture_card` (multi-column layered architecture boxes + connector arrows), and multi-question `quiz_card` (`0/N answered`, radio buttons, single **Check answers** + score & explanations) to `apps/mobile/src/schemas/lesson.ts` and `buildLessonPromptTemplate()`.
  - Implemented `StepTimelineView`, `ArchitectureCardView`, and `QuizCardView` in `apps/mobile/src/components/lessons/LessonRenderer.tsx` in pure monochrome AniUI styling.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (10/10 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (1447 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - In your ChatGPT "Cloud" thread, tap **Copy Lesson Prompt** in Omega, paste it as a follow-up in ChatGPT, and paste the JSON reply into **Paste JSON** to see the full native `architecture_card`, `step_timeline`, `comparison_table`, and multi-question `quiz_card`.

## 2026-12-05 — ChatGPT Copy Fix, Dynamic Gemini 3.5 Model Discovery & AI Enhance vs Keep Exact Modes
- **What changed:**
  - Fixed `extractJsonObject()` in `apps/mobile/src/schemas/lesson.ts` to collapse ChatGPT's double-escaped `\\"` quotes and strip all invalid Markdown backslash escapes (`\[`, `\]`, `\_`, `\.`, etc.), plus added `1. Copy Prompt` / `2. Paste Clipboard` buttons in `ImportLessonSheet.tsx`.
  - Fixed the `Close` button cutoff in `apps/mobile/src/screens/SettingsScreen.tsx` and added a **Test Key & Detect Model** action.
  - Upgraded `apps/mobile/src/services/aiLessonService.ts` to dynamically query `/v1beta/models`, prioritize Gemini 3.5+ Flash models, and auto-fallback on `404` deprecated models.
  - Added **AI Enhance** (summarize, clarify, design analogies/visuals) vs **Keep Exact** (strict verbatim wording organized into native blocks at `temperature: 0.1`) selector in `ImportLessonSheet.tsx` and `buildLessonPromptTemplate()`.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (10/10 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
- **Next steps:**
  - Test both **AI Enhance** and **Keep Exact** modes on Expo Go, then decide on retention features (spaced repetition / quick drill mode) or pulling in Tiers 2–7 of `content/logs.md`.

## 2026-12-05 — Native React Flow–Style Animated Canvas (`NodeFlowCanvas`) with Smart Auto-Layout
- **What changed:**
  - Added `apps/mobile/src/components/visuals/flowLayout.ts`: topological auto-layout (`buildSmartLayers`) that groups any directed graph (linear chains, fan-out, fan-in, cycles, disconnected nodes) into vertical layers (max 3 columns per row), plus `computeCanvasLayout` for responsive node positions.
  - Added `apps/mobile/src/components/visuals/NodeFlowCanvas.tsx`: dot-grid background, Reanimated marching-dash Bezier edges with arrowheads, top/bottom handle ports, deduplicated edge labels, tap-to-inspect nodes, **Play Flow / Pause / Step** controls, and an active-node inspector strip.
  - Rewired `FlowDiagram.tsx` and `ArchitectureCardView` (in `LessonRenderer.tsx`) to render through `NodeFlowCanvas`, so all existing Tier 1 seeds and imported/AI lessons get the animated canvas with no schema or prompt changes.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (11/11 tests, including fan-out/fan-in/cycle layout test).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (1449 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Check the canvas on Expo Go across Tier 1 lessons (`#78`, `#80`, `#120`) and the imported Cloud lesson; then decide between retention features (spaced repetition / quick drill) or syncing Tiers 2–7.

## 2026-12-06 — Monochrome Home Redesign, Unified Add Lesson, Swipe Animations & UX Safeguards
- **What changed:**
  - Redesigned `apps/mobile/src/screens/HomeScreen.tsx` in pure monochrome black & white matching the mockup: minimal header (`+` / `⋮`), Reanimated swipeable 5-day Date Strip backed by real SQLite completion dates, always-visible Search, left completed-concepts rail (`X done / Y total`), and notched monochrome Section cards with progress bars & `⋮` quick menus (**Add Lesson Here**, **Rename Section**, **Delete Section & Lessons**).
  - Added `apps/mobile/src/screens/SectionDetailScreen.tsx` for browsing lessons inside a section with staggered entrance animations.
  - Added `renameSection()` and `deleteSectionAndLessons()` (sync-ready soft-delete) in `apps/mobile/src/db/conceptRepository.ts`.
  - Replaced the 2-tab `ImportLessonSheet.tsx` with a single unified auto-detecting screen (1 paste box, Paste/Clear bar, shared **Simplify & Visualize** vs **Keep Exact Words** style toggle, collapsible free ChatGPT/Gemini prompt helper, plain-language copy).
  - Updated `SettingsScreen.tsx` and `App.tsx` with plain-language copy, preserved Add Lesson draft when visiting AI Settings, unsaved-work confirmation modals on both `Close` and Android hardware `Back`, confirmed API key removal, and Reanimated horizontal swipe gestures on `FlashcardsView` (`LessonRenderer.tsx`).
- **Verification:**
  - `cd apps/mobile && npm test` — passed (11/11 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (3641 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Preview the new Home, Section detail, unified Add Lesson, and swipe animations on Expo Go, then plan the Feynman Technique & spaced-repetition schedule attached to the top Date Strip.

## 2026-12-06 — WOVE-Style Radial Arc Date Dial & Compact Home Header
- **What changed:**
  - Built `apps/mobile/src/components/visuals/DateDialModal.tsx`: full-screen monochrome radial arc date dial inspired by WOVE with SVG arc + ticks, vertical drag/swipe Reanimated spring physics, focused center date readout with daily completion count, and `Jump to Today` / `Select` actions.
  - Updated `apps/mobile/src/screens/HomeScreen.tsx` to remove the inline 5-day date strip and daily banner, replacing them with a compact clickable date pill (`Dec 06 · Sun ⌄`) in the top header that opens `DateDialModal`.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (11/11 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
- **Next steps:**
  - Align on Feynman Technique + study methods (Building Blocks, Mind Palace / Journey, Spaced Repetition) before implementing the learning engine.

## 2026-12-06 — Spaced Repetition (SM-2), Feynman Technique Mode, Roulette Date Dial & Seamless SVG Folder Cards
- **What changed:**
  - Built `apps/mobile/src/services/feynmanEngine.ts` (SM-2 spaced repetition scheduler `calculateNextReview`, causal `extractBuildingBlocks` + deterministic shuffle, and `evaluateOfflineFeynman` keyword coverage + mental model comparison) and added optional `spotFeynmanGapsWithAi()` (~200 tokens) in `aiLessonService.ts`.
  - Added safe idempotent SQLite migrations for `lesson_progress` (`next_review_at`, `interval_days`, `ease_factor`, `repetitions`, `feynman_note`) and `saveFeynmanReview()` in `apps/mobile/src/db/conceptRepository.ts`.
  - Built `apps/mobile/src/screens/FeynmanScreen.tsx` (Building Blocks warm-up -> Teach It Simply -> Offline/AI Gap Check -> SM-2 Rating) wired into `LessonDetailScreen.tsx` (**Practice with Feynman**) and `App.tsx` (both single-lesson and Date Dial due-review queues with unsaved-draft Back guards).
  - Upgraded `apps/mobile/src/components/visuals/DateDialModal.tsx` to native roulette momentum scrolling (`Animated.FlatList` + UI-thread `useAnimatedScrollHandler` arc interpolation) displaying Spaced Repetition due-review counts and a **Start Feynman Review** button.
  - Built `apps/mobile/src/components/visuals/FolderCard.tsx` (unified seamless SVG folder silhouette with smooth concave tab curve, rotated 45° diamond icon badge, and spring press-slide micro-animation) wired into `HomeScreen.tsx`.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (12/12 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (3645 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Reload Expo Go to test flicking the roulette Date Dial, the seamless folder cards, and running a full Feynman session (offline or with your Gemini key) to see due reviews populate on future dates.

## 2026-12-06 — Circular Roulette Orbit, Keyboard Avoidance & SQLite `lesson_progress` Migration Fix
- **What changed:**
  - Fixed `DateDialModal.tsx` to compute exact circular orbit math (`sqrt(R² - dy²) - R` and `asin(dy / R)`) on the UI thread so dates hug and curve smoothly around the left SVG circle arc as you flick.
  - Wrapped `FeynmanScreen.tsx` in `KeyboardAvoidingView` + auto-scroll on input focus and added error handling around rating saves.
  - Added an automatic SQLite table rebuild migration in `conceptRepository.ts` when `lesson_progress.completed_at` has a legacy `NOT NULL` constraint so **Forgot** and **Shaky** SM-2 ratings save cleanly.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (12/12 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).

## 2026-12-06 — Exact 25° Polar Roulette Dial, Smart Adaptive Warm-Up & "Close the Gap" Follow-Up Loop
- **What changed:**
  - Updated `apps/mobile/src/components/visuals/DateDialModal.tsx` to use exact 25° polar arc placement (`translateX` + `translateY` compensation, `ITEM_HEIGHT = 104`, `ARC_RADIUS = 225`) so every date hugs its tick dot along the left circle while keeping smooth native roulette momentum.
  - Added `buildAdaptiveWarmUp()` in `apps/mobile/src/services/feynmanEngine.ts` (Building Blocks only for genuine flows/timelines/architectures/terminal sims -> else Command Builder -> else 1-question Recall Check -> else straight to Teach It Simply).
  - Added `evaluateFeynmanFollowUpWithAi()` in `apps/mobile/src/services/aiLessonService.ts` and wired a 1–2 round **"Close the Gap"** reply box directly beneath the Beginner Follow-Up Question in `FeynmanScreen.tsx` (re-scores Clarity and shows `✓ Gap Closed` when resolved).
- **Verification:**
  - `cd apps/mobile && npm test` — passed (12/12 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (3645 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Reload Expo Go to test the 25° polar roulette Date Dial, the `#1 chmod +x` Command Builder warm-up, and answering the AI's Beginner Follow-Up Question.

## 2026-12-06 — Anki-Style Early-Review Guard, Teach-the-Gap Explanations & Smart Rating Highlight
- **What changed:**
  - Added `isReviewDue()` and an Anki-style early-review guard inside `calculateNextReview()` (`apps/mobile/src/services/feynmanEngine.ts`) so practicing a lesson before its scheduled due date preserves `nextReviewAt` / `intervalDays` (while still allowing **Forgot** to reset to Tomorrow).
  - Updated `spotFeynmanGapsWithAi()` and `evaluateFeynmanFollowUpWithAi()` (`apps/mobile/src/services/aiLessonService.ts`) to return a concise plain-English `miniExplanation` whenever the user says *"I don't know"* or scores `Clarity <= 2/5`.
  - Updated `FeynmanScreen.tsx` to display the **Quick Explanation** + **Try Explaining It Now** button, show early-practice schedule notices (`Keep Dec 10 Schedule`), and dynamically highlight the matching rating button based on Clarity score (`<= 2` highlights **Forgot**).
- **Verification:**
  - `cd apps/mobile && npm test` — passed (12/12 tests, including early-review non-inflation assertion).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).

## 2026-12-06 — Blank-Slate Feynman Recall & Glitch-Free Polar `withDecay` Roulette Date Dial
- **What changed:**
  - Updated `FeynmanScreen.tsx` so **Teach It Simply** always starts with an empty text box (`""`) instead of pre-filling the previous saved explanation.
  - Replaced the `FlatList`-based `DateDialModal.tsx` with 7 fixed polar slots positioned directly on the 25° circle arc (`ARC_RADIUS = 225`, `ARC_CENTER_X = -115`) driven by a single continuous Reanimated `wheelPos` using `withDecay` (true roulette inertia) followed by `withSpring` snap—eliminating fast-flick recycling glitches and cramped spacing.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (12/12 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).

## 2026-12-06 — Full-Screen Roulette Touch Scroll, Section Descriptions & Monochrome Filing-Cabinet Home UI
- **What changed:**
  - Moved `panResponder.panHandlers` to the full-screen container in `apps/mobile/src/components/visuals/DateDialModal.tsx` so swiping anywhere on the screen spins the roulette dial while keeping the exact 25° polar arc physics.
  - Added `description` to `SectionSchema` (`lesson.ts`) and a safe idempotent SQLite migration (`ALTER TABLE sections ADD COLUMN description`) in `conceptRepository.ts`, plus Name + Description inputs in `HomeScreen.tsx`'s Create/Edit Folder modal.
  - Built `apps/mobile/src/components/visuals/FolderCabinet.tsx`: monochrome filing-cabinet stack with staggered Left/Right/Center SVG folder tabs, subtle perspective width taper, bottom drawer plate (`LIBRARY / NN FOLDERS`), and a smooth Reanimated spring pull-up preview card showing progress, description, `⋮` actions, and **`Open Folder →`**.
  - Updated `HomeScreen.tsx` to use a toggleable Search icon in the top header so the filing cabinet fills the screen cleanly.
- **Verification:**
  - `cd apps/mobile && npm test` — passed (12/12 tests).
  - `cd apps/mobile && npm run typecheck` — passed (0 errors).
  - `cd apps/mobile && npx expo export --platform android` — passed (3645 modules bundled to Hermes `.hbc`).
- **Next steps:**
  - Reload Expo Go to test full-screen swiping on the Date Dial, tapping through the monochrome filing cabinet, and adding/editing folder descriptions.

## 2026-12-06 — Zero-Modal White Cards, Multi-Provider AI Fallback, Flush Tabs, Full-Screen Date Swipe & JSON Detection Fix
- **What changed:**
  - **Flush Edge Folder Tabs:** Updated `buildCabinetFolderPath()` in `apps/mobile/src/components/visuals/FolderCabinet.tsx` so left-aligned tabs start flush at `x = 0` and right-aligned tabs end flush at `x = w`.
  - **Full-Screen Date Picker Swipe (No Modal):** Moved `DateDialModal` into the main screen router (`mode === "dateDial"`) and switched its `PanResponder` to capture-phase (`onMoveShouldSetPanResponderCapture`) on the full-screen canvas so swiping anywhere on the screen spins the wheel while preserving button taps.
  - **Multi-Provider AI + Automatic Fallback:** Added **Gemini**, **ChatGPT (OpenAI)**, and **Claude (Anthropic)** support in `apps/mobile/src/services/aiLessonService.ts`, `apps/mobile/src/services/aiProviderOrder.ts`, and `apps/mobile/src/screens/SettingsScreen.tsx` with per-provider key storage, Primary selection, connection tests, automatic fallback across connected agents, and active-provider labels in Import and Feynman results.
  - **Zero Modals & Zero Native Alerts:** Removed every `Alert.alert(...)` and `<Modal>` across `App.tsx`, `HomeScreen.tsx`, `LessonDetailScreen.tsx`, `ImportLessonSheet.tsx`, `SettingsScreen.tsx`, and `DateDialModal.tsx`, replacing them with crisp high-contrast white inline cards (`src/components/ui/inline-confirm-card.tsx`).
  - **Return to Home on Completion:** Marking a lesson complete, finishing a Feynman review, or deleting a lesson now navigates directly back to the Home folder cabinet.
  - **False JSON Detection Fix:** Added `looksLikeLessonJsonPayload()` in `apps/mobile/src/schemas/lesson.ts` so normal ChatGPT notes containing an example ```` ```json ```` snippet stay in Notes mode (keeping `Simplify & Visualize`, `Keep Exact Words`, `Create Visual Lesson`, and `Save Offline Without AI` visible), plus a manual `Use as Notes` / `Use as JSON` toggle.
- **Verification:**
  - Confirmed zero `Alert.alert` and zero `<Modal` usages in `apps/mobile/App.tsx` and `apps/mobile/src/`.
  - `cd apps/mobile && npm test`: 14/14 passed (added tests for `looksLikeLessonJsonPayload` and `buildProviderFallbackOrder`).
  - `cd apps/mobile && npm run typecheck`: 0 errors.
  - `cd apps/mobile && npx expo export --platform android`: 3647 modules bundled cleanly to Hermes `.hbc`.
- **Next steps:** Test all 7 improvements in Expo Go on device and continue iterating on UX or Phase 2 cloud sync as needed.

## 2026-12-06 — UI Polish, Settings Render Fix, Independent Button Spinners & 503 Model Fallback
- **What changed:**
  - **Compressed Folder Stack:** Removed the duplicate folder name label on the folder lip in `apps/mobile/src/components/visuals/FolderCabinet.tsx`, keeping only the right-aligned `completed/total` count and tightening `STRIP_HEIGHT` (`54`) and stack overlap (`-20`).
  - **Independent Import Spinners:** Replaced the shared `submitting` boolean in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx` with `activeAction` (`"ai" | "offline" | "json" | "saveDraft" | null`) so only the clicked button shows a loading spinner while sibling buttons stay cleanly disabled.
  - **Settings Render Error Fix:** Moved `onDirtyChange` sync in `apps/mobile/src/screens/SettingsScreen.tsx` out of the `setInputs` updater into a `useEffect` (fixes `Cannot update a component (OmegaApp) while rendering SettingsScreen`).
  - **Card Overflow Wrap Fix:** Added `flex-wrap` to the Paste/Clear/Badge action strip in `ImportLessonSheet.tsx` and provider header rows in `SettingsScreen.tsx` so buttons never overflow card borders.
  - **503 / 429 Intra-Provider Model Fallback:** Updated `apps/mobile/src/services/aiLessonService.ts` so transient `503`/`429`/`5xx` errors automatically fall back to the next candidate model (e.g., `gemini-3.5-flash` -> `gemini-3.5-flash-lite` -> `gemini-2.5-flash`) before falling back to the next AI provider.
- **Verification:** `npm test` (14/14 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3647 modules bundled cleanly).

## 2026-12-06 — React Flow Building Blocks Warm-Up & Seamless Folder Stack
- **What changed:**
  - **React Flow Building Blocks Warm-Up:** Added `apps/mobile/src/components/visuals/BuildingBlocksFlowCanvas.tsx` and wired it into `apps/mobile/src/screens/FeynmanScreen.tsx` with a native SVG dot-grid canvas, circular top/bottom handle ports, animated marching Bezier connectors, interactive dashed step slots, tap-to-wire node chips, tap-to-remove placed nodes, and per-node `✓`/`✕` validation feedback.
  - **Seamless Folder Stack (Zero Gap):** Adjusted `STRIP_HEIGHT` (`64`), overlap (`-32`), and bottom drawer plate overlap (`-24`) in `apps/mobile/src/components/visuals/FolderCabinet.tsx` so every folder body tucks cleanly behind the next folder's shoulder with zero black gap.
- **Verification:** `npm test` (14/14 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3648 modules bundled cleanly).

## 2026-12-06 — AFAIU Rebrand, Full-Screen Monochrome Grid Theme & Center-Outward Intro Animation
- **What changed:**
  - **Rebrand to AFAIU ("As Far As I Understand"):** Updated `apps/mobile/app.json` (`"name": "AFAIU"`), Date Dial header (`AFAIU`), Home update banner, Settings copy, and `AfaiuApp` in `App.tsx`, while preserving `omega_local.db` and SecureStore keys so existing user lessons and API keys remain intact.
  - **Full-Screen Monochrome Grid Theme:** Created `apps/mobile/src/components/visuals/GridBackground.tsx` (radial-faded monochrome SVG grid with subtle single-cell tap pulse on Home and Date Dial) and applied it globally behind every screen, replacing `BackgroundPaths`.
  - **Launch Intro Animation:** Created `apps/mobile/src/components/visuals/IntroGridOverlay.tsx` — concentric grid cells light up from center and ripple outward, while `"As Far"` (left) collapses inward to the right and `"I Understand"` (right) collapses inward to the left, meeting at center to reveal **`AFAIU`** before smoothly dissolving into Home (tap anywhere to skip).
- **Verification:** `npm test` (14/14 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3649 modules bundled cleanly).

## 2026-12-06 — Jura Intro Typography, Longer Pacing & Dead-Center Collapse
- **What changed:**
  - Installed `expo-font` and `@expo-google-fonts/jura` and loaded `Jura` weights in `apps/mobile/App.tsx`.
  - Updated `apps/mobile/src/components/visuals/IntroGridOverlay.tsx` to render `"As Far As I Understand"` (`Jura_500Medium`) and **`A F A I U`** (`Jura_700Bold`), extended the intro to ~3.4s, pinned `"As"` to exact screen center via equal `flex: 1` side columns so left & right collapse straight into the geometric center, and centered **`A F A I U`** with symmetric `gap: 10` (zero trailing `letterSpacing` offset).
- **Verification:** `npm test` (14/14 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,671 modules + 5 Jura font assets bundled cleanly).

## 2026-12-06 — Floating Curved-Notch Nav Bar, Practice Hub (Interleaved Drill + Cloze + Feynman) & Journey Grid Map
- **What changed:**
  - **Floating Curved-Notch Bottom Nav Bar:** Built `apps/mobile/src/components/ui/FloatingNavBar.tsx` with a monochrome white SVG curved-notch pill, spring-animated floating center **`+`** button, and 4 tabs (**Library**, **Practice**, **Journey**, **Review** with due-review badge dot). Automatically hides during focused sessions (Lesson Detail, active Drill/Cloze/Feynman, Import, Settings).
  - **Practice Engine & Hub:** Created `apps/mobile/src/services/practiceEngine.ts` and `apps/mobile/src/screens/PracticeScreen.tsx`:
    - **Interleaved Quick Drill:** User picks count (`5`, `10`, `15`, `All`); interleaves quizzes, flashcards, and command builders round-robin across all folders.
    - **Cloze / Fill-in-the-Blank:** User picks folder (`All Folders` or specific) and count (`5`, `10`, `15`, `All`); auto-blanks CLI commands, flags, inline code, and bold terms 100% offline with tap-to-reveal and `Missed (+1d)` / `Got It (+4d)` ratings that update Spaced Repetition schedules.
    - **Feynman Hub:** One-tap due review queue + quick-pick horizontal lesson launcher.
  - **Journey Grid Mastery Map:** Created `apps/mobile/src/screens/JourneyScreen.tsx` with folder filter chips, mastery progress bar, connected vertical Node Path (`Mastered`, `Due Review`, `New`), and crisp inline white preview card (zero modals) to jump into Lesson or Feynman.
  - **Layout Clearance:** Added bottom scroll padding on Home, Practice, Journey, and Review (`DateDialModal`) so no content overlaps the floating nav bar and all rows wrap cleanly inside cards.
- **Verification:** `npm test` (15/15 passed, including new `practiceEngine` tests), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,675 modules bundled cleanly).

## 2026-12-06 — Liquid-Bump Bottom Nav Bar & React Flow Journey DAG (Offline + AI)
- **What changed:**
  - **Liquid-Bump Bottom Nav Bar:** Rebuilt `apps/mobile/src/components/ui/FloatingNavBar.tsx` to match the video reference — a crisp white bottom dock with a 60fps UI-thread Reanimated SVG curved hill that glides smoothly to the active tab and lifts the active icon into the bump.
  - **Offline + AI Journey Graph Engine:** Created `apps/mobile/src/services/journeyGraph.ts` (`buildOfflineJourneyEdges`, `sanitizeJourneyEdges`, `computeJourneyGraphSignature`) + `generateJourneyGraphWithAi()` in `apps/mobile/src/services/aiLessonService.ts` + SQLite caching (`journey_graphs` table in `apps/mobile/src/db/conceptRepository.ts`).
  - **React Flow Journey Canvas:** Upgraded `apps/mobile/src/screens/JourneyScreen.tsx` to a branching React Flow–style DAG canvas with circular handle ports, smooth cubic Bezier curves, glowing white mastered nodes + animated lit edges, one-tap `Organize AI` button (when an AI key is connected), automatic offline DAG fallback (when no AI key is connected), and inline white preview card on node tap.
- **Verification:** `npm test` (16/16 passed, including `journeyGraph` DAG & cycle-sanitization tests), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,676 modules bundled cleanly).

## 2026-12-06 — Icons-Only Liquid Nav Bar Polish, Strict Mastered-Edge Animation & Role-Based Journey Nodes
- **What changed:**
  - **Icons-Only Liquid-Bump Nav Bar:** Updated `apps/mobile/src/components/ui/FloatingNavBar.tsx` and moved it outside `SafeAreaView` in `App.tsx` with `useSafeAreaInsets()` bottom padding so all 5 monochrome icons sit evenly aligned above the Android gesture bar with zero cutoff or uneven label spacing.
  - **Strict Mastered-Edge Animation:** Fixed edge lighting in `apps/mobile/src/screens/JourneyScreen.tsx` so **only** edges connected to glowing white `mastered` nodes animate with marching dashed white lines, while all other edges render as clean, static, greyed-out solid lines.
  - **Role-Based Node Shapes & Topic Icons:** Added pill/stadium roots (`inDegree === 0`), double-bordered branching hubs (`inDegree >= 2 || outDegree >= 2`), monospace `>_` badges for CLI lessons, and auto-matched monochrome topic icons (`Compass`, `GitFork`, `Shield`, `KeyRound`, `Cloud`, `Terminal`, `Layers`).
- **Verification:** `npm test` (16/16 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,676 modules bundled cleanly).

## 2026-12-06 — App-Wide Performance Optimizations & OpenRouter `:free` Lock
- **What changed:**
  - **AI Service Speed & Resilience (`apps/mobile/src/services/aiLessonService.ts`):** Added OpenRouter strictly locked to `:free` models (`baidu/ernie-5.5-flash-preview:free`, `nvidia/nemotron-3.5-super-vl:free`, `nvidia/nemotron-3-ultra-550b-a55b:free` with runtime `.endsWith(":free")` guard), `AbortController` timeouts (`18s` / `28s`) for fast fallback on stalled endpoints, cached working Gemini & OpenRouter models, in-memory SecureStore key/primary caching, and compact numeric IDs (`["0","1"]`) for ~5× faster Journey AI re-mapping.
  - **Journey Graph Rendering (`apps/mobile/src/screens/JourneyScreen.tsx`):** Precomputed node in/out-degree maps in `useMemo`, memoized `JourneyEdgePath`, and smoothed lit-edge animation (`strokeDasharray="8 8"`, `strokeLinecap="round"`, `16 → 0` over `900ms`).
  - **SQLite Indexes (`apps/mobile/src/db/conceptRepository.ts`):** Added indexes on `concepts(deleted_at, category)` and `lesson_progress(next_review_at)`.
  - **Settings UX & Cleanup:** Moved AI confirmation notices inline inside each provider card in `SettingsScreen.tsx`, lowered nav bar icons in `FloatingNavBar.tsx`, and removed unused `BackgroundPaths.tsx`.
- **Verification:** `npm test` (16/16 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,676 modules bundled cleanly).

## 2026-12-07 — Phase 2 Cloud Account & Multi-Device Sync (FastAPI + Neon PostgreSQL + Render + Mobile UI)
- **What changed:**
  - **Backend API (`apps/api/`):** Built N-tier FastAPI + SQLModel service (`app/core/`, `app/models/entities.py`, `app/schemas/`, `app/repositories/`, `app/services/`, `app/routers/`, `app/main.py`):
    - Stateless JWT Auth (`/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/me`) with Argon2 password hashing (`pwdlib`), `slowapi` rate limiting, and strict registration password rules (8+ chars, 1 uppercase, 1 lowercase, 1 number, 1 special char).
    - Full Delta Sync (`/sync`) merging Folders (`sections`), Lessons (`concepts` with JSONB blocks, `is_custom_override`, `deleted_at`), Progress & Spaced Repetition (`lesson_progress`), and AI Journey Graphs (`journey_graphs`) using Last-Write-Wins by `updated_at`.
    - Ready for free **Neon PostgreSQL** + **Render** deploy (`Dockerfile`, `render.yaml`, `apps/api/.env.example`, `/health`).
  - **Mobile Cloud Sync (`apps/mobile/`):**
    - Added `exportSyncSnapshot()` and `applySyncSnapshot()` in `src/db/conceptRepository.ts`.
    - Created `src/services/cloudSyncService.ts` (reads `EXPO_PUBLIC_API_URL`, stores JWTs in `expo-secure-store`, auto-refreshes expired tokens, shows `"Waking up server..."` on Render cold starts) and `src/services/passwordPolicy.ts`.
    - Added monochrome **Cloud Account & Multi-Device Sync (Optional)** card to `src/screens/SettingsScreen.tsx` matching AFAIU's black & white Grid theme (Sign In / Register toggle, live 5-rule password checklist, display-only `Server: ...` line, `Sync Now`, `Sign Out` with inline white confirm card, and auto-sync right after Sign In).
- **Verification:**
  - Backend: `cd apps/api && uv run pytest -v` (3/3 passed).
  - Mobile: `cd apps/mobile && npm test` (17/17 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,678 modules bundled cleanly).
- **Next steps:** Deploy `apps/api` to Render with your Neon `DATABASE_URL`, set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env`, and test multi-device sync on phone.

## 2026-12-07 — AFAIU Monochrome 5-Node "A" App Icon & Splash Assets + Local Docker Compose
- **What changed:**
  - Populated root `docker-compose.yml` with `postgres:17-alpine` + FastAPI `api` service for local testing (validated via `docker compose config`).
  - Generated and wired all 6 crisp monochrome AFAIU app icon and splash PNG assets into `apps/mobile/assets/` (`icon.png`, `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png`, `splash-icon.png`, `favicon.png`) featuring the glowing 5-node geometric "A", 1:1 square bottom nodes, pure `#000000` top-triangle interior, and radial-faded grid background.
- **Verification:** `docker compose config --quiet` valid; all 6 PNG assets verified in `apps/mobile/assets/` matching `app.json` paths.

## 2026-12-07 — README.md & AFAIU v1.0.0 Android APK Build (EAS)
- **What changed:**
  - Created root `README.md` with centered AFAIU logo header, monochrome badges, About, Tech Stack, Libraries Used, Startup guide, and MIT License.
  - Updated `apps/mobile/app.json` (`slug: "afaiu"`, `android.package: "com.afaiu.mobile"`, `updates.url`, and linked EAS project `@roam-cmd/afaiu`, ID `21574cd4-9736-4fde-ae6b-17859ecde5d4`).
  - Queued v1.0.0 Android `.apk` build on EAS (`preview` profile, keystore created, channel `preview`).
- **Verification:** `npm test` (17/17 passed), `npm run typecheck` (0 errors), EAS build queued at `https://expo.dev/accounts/roam-cmd/projects/afaiu/builds/78d34a3d-03d9-4a1d-92df-9cb731a15d29`.

## 2026-12-07 — Clean-Slate Fresh Install ("Getting Started → How AFAIU Works")
- **What changed:**
  - Removed auto-seeding of the 13 `Tier 1 · Linux` lessons from `apps/mobile/src/db/conceptRepository.ts`.
  - Added `apps/mobile/src/db/welcomeLesson.ts` seeding a single deletable **"Getting Started → How AFAIU Works"** walkthrough lesson (micro-cards, interactive flow diagram, and quick check) strictly on brand-new installs (`COUNT(*) === 0`, so deleting it keeps it deleted permanently).
- **Verification:** `npm test` (17/17 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,678 modules bundled cleanly).

## 2026-12-08 — In-App First-Launch Interactive Tutorial & README Early-Stage Disclaimer
- **What changed:**
  - Added `> [!WARNING]` Early-Stage Disclaimer and a full 11-step User Tutorial to root `README.md`.
  - Created `apps/mobile/src/screens/OnboardingTutorialScreen.tsx` — a 7-step monochrome Grid interactive walkthrough (Welcome, Filing-Cabinet Library, Add Lessons `+`, Feynman Mode, Practice Hub, Journey Map & Review Dial, and Optional AI & Cloud Sync) with Jura headings, progress bar, step dots, Back/Next/Skip, and zero modals.
  - Added `app_meta` key-value table (`getAppMeta` / `setAppMeta`) in `apps/mobile/src/db/conceptRepository.ts` and wired automatic first-launch presentation in `apps/mobile/App.tsx` (persisted once completed) plus an **App Tutorial** replay shortcut inside the Home `⋮` menu (`HomeScreen.tsx`).
- **Verification:** `npm test` (18/18 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,679 modules bundled cleanly).

## 2026-12-09 — Folder Picker for JSON & AI Imports (`ImportLessonSheet`)
- **What changed:** Fixed `ImportLessonSheet.tsx` so pasting JSON or notes always shows a folder picker with an `Auto: <JSON folder>` / `AI Auto` pill alongside every existing folder and `+ New Folder`. `handleSaveJson` now passes the chosen folder as `overrideSection` to `importConceptJson()`, and Save buttons explicitly display the destination folder (`Save to "<folder>"`).
- **Affected files:** `apps/mobile/src/components/lessons/ImportLessonSheet.tsx`
- **Verification:** `cd apps/mobile && npm test` (18/18 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,679 modules bundled cleanly).
- **Next steps:** Publish OTA update (`--update`) when ready to push to installed Android devices.

## 2026-12-13 — v1.1.0 Milestone: Lesson Editor, Feynman History React Flow, Auto-Read, Connected Lessons, Folder Sort/Filter & Spaced Notifications
- **What changed:**
  1. **Lesson Editor (`EditLessonScreen.tsx`):** Added structured visual block/card editing, block reordering/adding/deletion, live `Raw JSON` toggle, and `Refine Lesson with AI` prompt, updating lessons in place while preserving progress, history, and links.
  2. **Spaced-Repetition Auto-Read:** Rating any spaced review (`Forgot`, `Shaky`, or `Nailed It` in Feynman, plus Cloze reviews) now automatically marks the lesson as Read/Completed (`completed_at` set) while keeping `Forgot` scheduled due tomorrow. Also preserved SM-2 schedules when manually toggling Unread.
  3. **Feynman Explanation History & React Flow (`FeynmanHistoryFlow.tsx`):** Added SQLite `feynman_attempts` table (with legacy `feynman_note` backfill) and a monochrome React Flow attempt progression canvas showing date, AI clarity score (`1–5`), self-rating, and tap-to-inspect explanation + AI gap feedback in both `LessonDetailScreen` and `FeynmanScreen` (Step 3 collapsible).
  4. **Always-Visible AI Gap Spotter:** `FeynmanScreen` now always displays the AI Gap Spotter card, auto-runs AI clarity scoring when an AI key is saved, and provides a draft-preserving `Add AI Key` shortcut when offline.
  5. **Spaced Repetition Android Notifications (`reviewNotificationService.ts`):** Installed `expo-notifications`, bumped `app.json` to `1.1.0`, added Settings toggle + reminder time controls + test alert, and scheduled Android local notifications strictly on calendar dates with due reviews.
  6. **Connected Lessons:** Added `concept_links` table and inline `Connected Lessons` linker (`Prerequisite → This`, `This → Next`, `Related`) with tap-for-options (`Open Lesson`, `Feynman`, `Unlink`) inside `LessonDetailScreen`, merged as locked priority edges onto `JourneyScreen`.
  7. **Folder Sort & Filter (`SectionDetailScreen.tsx`):** Added Status Filter pills (`All`, `Unread`, `Completed`, `Due`) and persisted Sort Order (`Custom` with manual `↑`/`↓` reordering, `Newest`, `Oldest`, `A–Z`, `Due Soonest`) per folder.
  8. **Phase 2 Cloud Sync (`apps/api/` & `cloudSyncService.ts`):** Extended FastAPI SQLModel/Pydantic sync contracts backwards-compatibly for `feynman_attempts`, `concept_links`, and `concepts.sort_order` with idempotent `ALTER TABLE` startup migration.
- **Affected files:** `apps/mobile/app.json`, `apps/mobile/package.json`, `apps/mobile/App.tsx`, `apps/mobile/src/schemas/lesson.ts`, `apps/mobile/src/db/conceptRepository.ts`, `apps/mobile/src/db/welcomeLesson.ts`, `apps/mobile/src/services/aiLessonService.ts`, `apps/mobile/src/services/cloudSyncService.ts`, `apps/mobile/src/services/journeyGraph.ts`, `apps/mobile/src/services/reviewNotificationService.ts`, `apps/mobile/src/components/visuals/FeynmanHistoryFlow.tsx`, `apps/mobile/src/screens/EditLessonScreen.tsx`, `apps/mobile/src/screens/FeynmanScreen.tsx`, `apps/mobile/src/screens/LessonDetailScreen.tsx`, `apps/mobile/src/screens/JourneyScreen.tsx`, `apps/mobile/src/screens/SectionDetailScreen.tsx`, `apps/mobile/src/screens/SettingsScreen.tsx`, `apps/mobile/src/__tests__/lessonPipeline.test.mts`, `apps/api/app/models/entities.py`, `apps/api/app/core/database.py`, `apps/api/app/schemas/sync.py`, `apps/api/app/repositories/sync_repo.py`, `apps/api/app/services/sync_service.py`, `apps/api/tests/test_auth_and_sync.py`.
- **Verification:** `cd apps/api && uv run pytest -v` (3/3 passed), `cd apps/mobile && npm test` (19/19 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,745 modules bundled cleanly).
- **Next steps:** Push commits so Render auto-deploys the updated FastAPI sync API, and build the v1.1.0 Android `.apk` via EAS Build for native `expo-notifications` support.

## 2026-12-13 — Journey Node-Tap Edge Animation & Unified Spaced Repetition Schedule Views
- **What changed:**
  1. **Node-Click Line Animations (`JourneyScreen.tsx` & `FeynmanHistoryFlow.tsx`):** Tapping any node on the Journey React Flow graph now lights up and animates all incoming and outgoing Bezier connections (plus arrowheads, ports, and direct neighbors) using the signature white marching-dash animation while dimming unrelated edges. Also enabled selected-node edge animation in `FeynmanHistoryFlow`.
  2. **All Spaced Repetition Schedules (`DateDialModal.tsx` & `PracticeScreen.tsx`):** Added a `Date Dial | All Schedules (N)` toggle on the far-right Calendar tab showing every scheduled lesson grouped chronologically (`Due Today`, `Tomorrow`, upcoming dates) with interval/repetition stats and 1-tap `Review` / `Open Lesson` actions, plus lesson title previews on the Date Dial itself and a `Spaced Repetition Schedule` list inside the `Practice` tab's Feynman card.
- **Affected files:** `apps/mobile/src/screens/JourneyScreen.tsx`, `apps/mobile/src/components/visuals/FeynmanHistoryFlow.tsx`, `apps/mobile/src/components/visuals/DateDialModal.tsx`, `apps/mobile/src/screens/PracticeScreen.tsx`, `apps/mobile/App.tsx`.
- **Verification:** `cd apps/mobile && npm test` (19/19 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,745 modules bundled cleanly).
- **Next steps:** Ready for instant OTA update (`--update` -> `v1.1.1`) onto `v1.1.0` Android devices.

## 2026-12-13 — Monochrome All Schedules Calendar, Full-Screen Launch Update Takeover & Refreshed Getting Started
- **What changed:**
  1. **Monochrome All Schedules Calendar (`DateDialModal.tsx`):** Replaced the flat schedule list with a full-month monochrome calendar grid featuring Prev/Next month controls, 4-level intensity shading (`0`, `1`, `2-3`, `4+` scheduled lessons) with a legend, and tap-a-day inspection rendering that day's scheduled lessons (`Review` / `Open Lesson` / `Review All`) right below.
  2. **Full-Screen OTA Update Takeover (`appUpdates.ts`, `UpdateAvailableScreen.tsx`, `HomeScreen.tsx`, `App.tsx`):** Removed the Home top update banner completely; when `expo-updates` detects an update on launch, `UpdateAvailableScreen` now opens first with the incoming `releaseLabel`, bulleted `releaseNotes`, `Update & Restart Now`, and `Not Now (Study Offline)`.
  3. **Getting Started & App Tutorial Refresh (`welcomeLesson.ts`, `conceptRepository.ts`, `OnboardingTutorialScreen.tsx`):** Updated `How AFAIU Works` (`afaiu-welcome-v2`, auto-upgrading untouched starter lessons on existing installs) and the 7-step interactive `OnboardingTutorialScreen` to cover all `v1.1` features.
- **Affected files:** `apps/mobile/src/components/visuals/DateDialModal.tsx`, `apps/mobile/src/services/appUpdates.ts`, `apps/mobile/src/screens/UpdateAvailableScreen.tsx`, `apps/mobile/src/screens/HomeScreen.tsx`, `apps/mobile/App.tsx`, `apps/mobile/src/db/welcomeLesson.ts`, `apps/mobile/src/db/conceptRepository.ts`, `apps/mobile/src/screens/OnboardingTutorialScreen.tsx`.
- **Verification:** `cd apps/mobile && npm test` (19/19 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,746 modules bundled cleanly).
- **Next steps:** Type `--update` to bump OTA release notes and publish to `v1.1.0` devices.

## 2026-12-13 — Spaced Repetition Rating Confirmation & Return-to-Folder Navigation
- **What changed:**
  1. **Inline Rating Confirmation (`FeynmanScreen.tsx`):** Tapping `Forgot`, `Shaky`, or `Nailed It` now shows an inline monochrome `InlineConfirmCard` summarizing the exact next review schedule and confirming before saving.
  2. **Return to Lesson's Folder (`App.tsx`):** After completing a single Feynman review, the app now navigates back to that lesson's folder (`mode = "section"`, `activeSectionName = lessonFolder`) instead of resetting to the Home cabinet.
- **Affected files:** `apps/mobile/src/screens/FeynmanScreen.tsx`, `apps/mobile/App.tsx`.
- **Verification:** `cd apps/mobile && npm test` (19/19 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,746 modules bundled cleanly).
- **Next steps:** Type `--update` to publish `v1.1.3` OTA.

## 2026-12-13 — Lucide Topic Icons Across Lesson Cards, Diagrams & Timelines
- **What changed:**
  1. **Schema & Prompt (`lesson.ts`):** Added optional `icon` field to `MicroCardSchema`, `FlowNodeSchema`, `TimelineStepSchema`, and `ArchitectureNodeSchema`, and updated `buildLessonPromptTemplate` so AI outputs matching Lucide icon names.
  2. **Icon Resolver (`topicIconKey.ts`, `TopicIcon.tsx`):** Built a 24-icon Lucide resolver that honors explicit `"icon"` names and automatically infers icons from card/node keywords (Monitor, Server, Database, Box, Cart, Wallet, Tag, Refresh, Shield, Key, Lock, Cloud, Terminal, etc.) so existing and offline-pasted lessons get icons automatically.
  3. **Renderers (`LessonRenderer.tsx`, `NodeFlowCanvas.tsx`, `FlowDiagram.tsx`, `flowLayout.ts`):** Rendered monochrome Lucide stroke icons inside Micro Cards, Architecture Card nodes, Flow Diagram nodes (plus active inspector), and Step Timelines.
- **Affected files:** `apps/mobile/src/schemas/lesson.ts`, `apps/mobile/src/components/visuals/topicIconKey.ts`, `apps/mobile/src/components/visuals/TopicIcon.tsx`, `apps/mobile/src/components/visuals/flowLayout.ts`, `apps/mobile/src/components/visuals/FlowDiagram.tsx`, `apps/mobile/src/components/visuals/NodeFlowCanvas.tsx`, `apps/mobile/src/components/lessons/LessonRenderer.tsx`, `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `cd apps/mobile && npm test` (20/20 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,748 modules bundled cleanly).
- **Next steps:** Type `--update` to push this OTA (`v1.1.4`).

## 2026-12-13 — Subject-Neutral AI Lesson Prompt Template
- **What changed:** Replaced the hardcoded backend/tech examples (`FastAPI Backend`, `PostgreSQL`, `GET /products`) in `buildLessonPromptTemplate()` (`apps/mobile/src/schemas/lesson.ts`) with subject-neutral examples (`Input / Trigger`, `Core Process`, `Final Outcome`, `Biology / History / Finance / Software`) so the prompt works naturally for any subject.
- **Affected files:** `apps/mobile/src/schemas/lesson.ts`
- **Verification:** `cd apps/mobile && npm test` (20/20 passed), `npm run typecheck` (0 errors).
- **Next steps:** Include in next OTA update (`--update`).

## 2026-12-14 — Rich Chatbot Formatting: Visual Compare, Callouts, Badges, Checklists, Diffs & Inline Rich Text
- **What changed:**
  1. **Zod Schemas & AI Prompt (`lesson.ts`):** Added `callout_card` (`note`, `tip`, `warning`, `important`, `caution` + optional collapsible details), `visual_compare` (inspection panels with verdict badges, code headers, and `included`/`excluded`/`neutral` icon rows), plus optional `badge`, `checklist`, and `diff` on `micro_cards`. Updated `buildLessonPromptTemplate()` to document all 12 block types and inline formatting.
  2. **Monochrome Native Renderers (`LessonRenderer.tsx`):** Extended `FormattedText` to render `**bold**`, `*italic*`, `~~strikethrough~~`, `` `inline code` ``, and `<kbd>Key</kbd>` keycaps; added `CalloutCardView`, `VisualCompareView`, and `micro_cards` badge/checklist/diff rendering.
  3. **Lesson Editor (`EditLessonScreen.tsx`) & Tests (`lessonPipeline.test.mts`):** Added editor support for `callout_card` and `visual_compare` and unit tests validating the new schemas.
- **Affected files:** `apps/mobile/src/schemas/lesson.ts`, `apps/mobile/src/components/lessons/LessonRenderer.tsx`, `apps/mobile/src/screens/EditLessonScreen.tsx`, `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `cd apps/mobile && npm test` (21/21 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,748 modules bundled cleanly).
- **Next steps:** Type `--update` to publish this OTA (`v1.1.6`).

## 2026-12-14 — App-Wide Keyboard-Aware Scrolling & Auto-Scroll Into View
- **What changed:**
  1. **`KeyboardScrollView` & `Input` Auto-Scroll (`keyboard-scroll-view.tsx`, `input.tsx`):** Built a shared keyboard-aware scroll wrapper that listens to `Keyboard` events, dynamically expands `paddingBottom` by `keyboardHeight + 110` so bottom inputs and their Save buttons can always scroll well above tall Android keyboards, and uses `TextInput.State.currentlyFocusedInput().measureInWindow()` (triggered both on keyboard open and when switching `<Input>` focus) to automatically scroll the active input into view.
  2. **Upgraded All 6 Input Screens & Nav Bar (`ImportLessonSheet.tsx`, `SettingsScreen.tsx`, `LessonDetailScreen.tsx`, `EditLessonScreen.tsx`, `FeynmanScreen.tsx`, `HomeScreen.tsx`, `App.tsx`):** Replaced plain outer `ScrollView` / `KeyboardAvoidingView` wrappers across every screen with text inputs, added `autoFocus` on `+ New Folder` inputs, and hid `FloatingNavBar` whenever the soft keyboard is open.
- **Affected files:** `apps/mobile/src/components/ui/keyboard-scroll-view.tsx`, `apps/mobile/src/components/ui/input.tsx`, `apps/mobile/src/components/lessons/ImportLessonSheet.tsx`, `apps/mobile/src/screens/SettingsScreen.tsx`, `apps/mobile/src/screens/LessonDetailScreen.tsx`, `apps/mobile/src/screens/EditLessonScreen.tsx`, `apps/mobile/src/screens/FeynmanScreen.tsx`, `apps/mobile/src/screens/HomeScreen.tsx`, `apps/mobile/App.tsx`.
- **Verification:** `cd apps/mobile && npm test` (21/21 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,749 modules bundled cleanly).
- **Next steps:** Ready for instant OTA update (`--update` -> `v1.1.7`).

## 2026-12-14 — Generalized `slot_lanes` Block (Grouped Slot / Batch Visuals)
- **What changed:**
  1. **Schema & Subject-Neutral AI Prompt (`lesson.ts`):** Added `SlotLaneSchema` and `SlotLanesBlockSchema` (`type: "slot_lanes"` with `heading`, optional `caption`, and `lanes` containing `label`, optional `badge`, `highlight`: `"active" | "normal" | "dim"`, and `slots: string[]`). Added it to `buildLessonPromptTemplate()` using a general example (`Group 1 / PART A`, `Group 2 / PART B`).
  2. **Renderer & Editor (`LessonRenderer.tsx`, `EditLessonScreen.tsx`, `lessonPipeline.test.mts`):** Added `SlotLanesView` rendering monochrome grouped slot lanes with badges and optional caption, added `SLOT LANES` to `EditLessonScreen`, and added schema test coverage.
- **Affected files:** `apps/mobile/src/schemas/lesson.ts`, `apps/mobile/src/components/lessons/LessonRenderer.tsx`, `apps/mobile/src/screens/EditLessonScreen.tsx`, `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `cd apps/mobile && npm test` (21/21 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,749 modules bundled cleanly).
- **Next steps:** Ready for instant OTA update (`--update` -> `v1.1.7`).

## 2026-12-14 — Side-by-Side `card_grid` Block & `visual_compare` Side-by-Side Layout
- **What changed:**
  1. **Schema & Generalized AI Prompt (`lesson.ts`):** Added `CardGridItemSchema` and `CardGridBlockSchema` (`type: "card_grid"` with `columns: 1 | 2`, centered tile `title`/`subtitle`/`badge`/`icon`, plus optional `footerStat` & `footerDetail`) and added `layout: "stack" | "side_by_side"` to `VisualCompareBlockSchema`. Updated `buildLessonPromptTemplate()` with a subject-neutral `card_grid` example.
  2. **Renderer, Editor & Tests (`LessonRenderer.tsx`, `EditLessonScreen.tsx`, `lessonPipeline.test.mts`):** Added `CardGridView`, updated `VisualCompareView` for 2-column side-by-side panels, added `CARD GRID` to `EditLessonScreen`, and added unit test coverage.
- **Affected files:** `apps/mobile/src/schemas/lesson.ts`, `apps/mobile/src/components/lessons/LessonRenderer.tsx`, `apps/mobile/src/screens/EditLessonScreen.tsx`, `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `cd apps/mobile && npm test` (21/21 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,749 modules bundled cleanly).
- **Next steps:** Type `--update` to publish `v1.1.8` OTA.

## 2026-12-14 — Folder Search Bar & Deterministic `Newest` / `Oldest` Sort Tie-Breaker
- **What changed:**
  1. **Fixed `Newest` / `Oldest` Sort Tie-Breaker (`SectionDetailScreen.tsx`):** When multiple lessons in a folder share the exact same `updatedAt` timestamp (e.g. from bulk reordering/syncing), `newest` and `oldest` previously returned `0` and showed identical order. Added opposing tie-breakers (`sortOrder` / `id`) so `Newest` and `Oldest` always reverse cleanly.
  2. **Per-Folder Search Bar (`SectionDetailScreen.tsx`):** Added an inline search bar (`Search in <folder>...` with clear `X` button, wrapped in `KeyboardScrollView`) that filters lessons by title and tagline alongside the status pills.
- **Affected files:** `apps/mobile/src/screens/SectionDetailScreen.tsx`
- **Verification:** `cd apps/mobile && npm test` (21/21 passed), `npm run typecheck` (0 errors), `npx expo export --platform android` (3,749 modules bundled cleanly).
- **Next steps:** Type `--update` to publish `v1.1.9` OTA.

## 2026-12-14 — Added Generalized `cell_matrix` Lesson Block
- **What changed:**
  - Added `CellMatrixCellSchema` and `CellMatrixBlockSchema` (`type: "cell_matrix"`, `3–5` columns, per-cell states `normal | scanned | match | skipped`, optional `badge`, `caption`, `footerBadge`) to `apps/mobile/src/schemas/lesson.ts` and documented it in `buildLessonPromptTemplate()` with a subject-neutral example.
  - Implemented monochrome `CellMatrixView` in `apps/mobile/src/components/lessons/LessonRenderer.tsx` with per-cell state icons (`Search`, `Check`, `Minus`), interactive cell tap selection, and an optional `Scan` / `Pause` / `Reset` step-through animation.
  - Updated `apps/mobile/src/screens/EditLessonScreen.tsx` (`blockTypeLabel` and editor fallback) and added `cell_matrix` validation coverage in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm test` (`21/21` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3749` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to bump release notes and publish an OTA update.

## 2026-12-14 — Added Confirm Password & Eye Reveal on Account Registration
- **What changed:**
  - Updated `apps/mobile/src/screens/SettingsScreen.tsx` to add an eye reveal toggle (`Eye` / `EyeOff`) on the password input (both Sign In and Register) and a **Confirm password** input with its own eye reveal toggle, live match indicator, and submit/disable validation when registering.
- **Verification:** `npm test` (`21/21` passed), `npm run typecheck` (`0` errors).
- **Next steps:** Run `--update` whenever ready to include this in the OTA release notes.

## 2026-12-14 — Forward-Compatible Block Fallback & Post-Sync OTA Check
- **What changed:**
  - Added `UnsupportedBlockSchema` (`type: "unsupported_block"`) and `parseStoredLessonBlocks()` in `apps/mobile/src/schemas/lesson.ts` so older bundles never crash the library when cloud-synced lessons contain newer block types (while preserving raw `blocks_json` in SQLite).
  - Updated `rowToConcept()` in `apps/mobile/src/db/conceptRepository.ts` to use `parseStoredLessonBlocks()`.
  - Added an `unsupported_block` monochrome fallback card in `apps/mobile/src/components/lessons/LessonRenderer.tsx` and `blockTypeLabel` support in `apps/mobile/src/screens/EditLessonScreen.tsx`.
  - Updated `App.tsx` `onLibrarySynced` to immediately check for OTA updates after cloud sign-in/sync and surface `UpdateAvailableScreen` without requiring an app restart.
  - Added unit test coverage for `parseStoredLessonBlocks` in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm test` (`22/22` passed), `npm run typecheck` (`0` errors).
- **Next steps:** Run `--update` whenever ready to include this in the OTA release notes.

## 2026-12-15 — Added Branching Tree & Flow Examples to AI Prompt Instructions
- **What changed:**
  - Updated `buildLessonPromptTemplate()` in `apps/mobile/src/schemas/lesson.ts` so `architecture_card` demonstrates a 1-root-to-2-branch layout and `flow_diagram` is explicitly shown with a branching `nodes` + `edges` example.
- **Verification:** `npm test` (`22/22` passed), `npm run typecheck` (`0` errors).
- **Next steps:** Run `--update` whenever ready to include this in the OTA release notes.

## 2026-12-15 — Enforced 100% Completeness in AI Lesson Prompt Template
- **What changed:**
  - Updated `buildLessonPromptTemplate()` in `apps/mobile/src/schemas/lesson.ts` for both `enhance` and `exact` modes with explicit **100% completeness** instructions telling the AI to include every section, sub-point, example, code snippet, edge case, and takeaway by splitting across more cards/blocks instead of summarizing away details.
- **Verification:** `npm test` (`22/22` passed), `npm run typecheck` (`0` errors).
- **Next steps:** Run `--update` whenever ready to publish an OTA update with this prompt improvement.

## 2026-12-15 — Generalized `card_grid` with 3-Column Layout, `bannerTitle`, and `footerIcon`
- **What changed:**
  - Extended `CardGridBlockSchema` in `apps/mobile/src/schemas/lesson.ts` to support `columns: 1 | 2 | 3`, optional `bannerTitle`, and optional `footerIcon`, and documented them with subject-neutral examples in `buildLessonPromptTemplate()`.
  - Updated `CardGridView` in `apps/mobile/src/components/lessons/LessonRenderer.tsx` to render the optional full-width `bannerTitle` header, 1–3 column grids with clean row padding, and `footerIcon` alongside `footerDetail`.
  - Updated `card_grid` coverage in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm test` (`22/22` passed), `npm run typecheck` (`0` errors).
- **Next steps:** Run `--update` whenever ready to include this in the OTA release notes.

## 2026-12-15 — Smart Source Resolution in AI Prompt Template (Removed Empty `My notes:`)
- **What changed:**
  - Replaced the dangling `My notes:` footer in `buildLessonPromptTemplate()` (`apps/mobile/src/schemas/lesson.ts`) with an explicit `SOURCE TO CONVERT` fallback rule when empty (converts notes pasted below if present, otherwise converts the AI's immediately preceding explanation without asking for notes) and `SOURCE NOTES TO CONVERT:` when `rawNotes` are supplied.
  - Updated `handleCopyPrompt` in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx` to automatically attach non-JSON notes already typed/pasted in the input box, and updated `generateLessonWithAi` in `apps/mobile/src/services/aiLessonService.ts` + tests in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm test` (`22/22` passed), `npm run typecheck` (`0` errors).
- **Next steps:** Run `--update` whenever ready to publish an OTA update.

## 2026-12-15 — Added "New Lesson" / "New Folder" Options to Plus Buttons on Folders View
- **What changed:**
  - Updated the top-right `+` button on `apps/mobile/src/screens/HomeScreen.tsx` to toggle an inline white **CREATE** card with **New Lesson** and **New Folder** options.
  - Updated the bottom dock center `+` button in `apps/mobile/src/components/ui/FloatingNavBar.tsx` (wired via `apps/mobile/App.tsx`) to also pop up **New Lesson** and **New Folder** options.
  - Left the `+ Add Lesson` button inside an opened folder (`SectionDetailScreen.tsx`) completely untouched so it continues adding lessons directly into that folder.
- **Verification:** `npm test` (`22/22` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3749` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-15 — Fixed `extractJsonObject` for Raw JSON Containing Inner Code Fences
- **What changed:**
  - Updated `extractJsonObject()` in `apps/mobile/src/schemas/lesson.ts` to preserve raw `{ ... }` JSON objects directly instead of matching inner ` ```...``` ` code fences embedded inside string values, and only unwrap outer or `{...}`-wrapped markdown fences.
  - Added regression test in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm test` (`23/23` passed), `npm run typecheck` (`0` errors).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-16 — Added 6-Digit Email Verification on Registration (Brevo HTTPS + Mobile OTP)
- **What changed:**
  - **Backend (`apps/api/`):**
    - Added Brevo HTTPS email delivery in `apps/api/app/services/email_service.py` (`BREVO_API_KEY`, `EMAIL_SENDER_ADDRESS`, `EMAIL_SENDER_NAME` in `config.py` / `.env.example`, with non-production dev/test skip fallback).
    - Added `email_verified`, `verification_code_hash`, `verification_expires_at`, and `verification_attempts` to `User` (`entities.py`) and idempotent `ALTER TABLE users` migrations in `database.py` (defaulting existing users to `email_verified = TRUE` so existing accounts stay active).
    - Updated `POST /auth/register` to issue a hashed 6-digit OTP (10-minute expiry, max 5 wrong attempts), added `POST /auth/verify-email` and `POST /auth/resend-code` in `routers/auth.py` + `services/auth_service.py`, and updated `POST /auth/login` to return `403 EMAIL_NOT_VERIFIED` and resend a code if an unverified account tries to sign in.
    - Updated `apps/api/tests/test_auth_and_sync.py` to test registration OTP, wrong-code rejection, resend, verification, unverified login block, and sync.
  - **Mobile (`apps/mobile/`):**
    - Updated `apps/mobile/src/services/cloudSyncService.ts` (`registerCloudAccount`, `verifyCloudEmail`, `resendVerificationCode`, `EmailNotVerifiedError`) and `apps/mobile/src/screens/SettingsScreen.tsx` to show an inline 6-digit verification code flow with **Verify & Sync** and **Resend Code**.
- **Verification:** `uv run pytest` (`3/3` passed), `npm test` (`23/23` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3749` modules bundled cleanly).
- **Next steps:** Set `BREVO_API_KEY` and `EMAIL_SENDER_ADDRESS` on Render, deploy `apps/api`, and run `--update` for the mobile OTA update.

## 2026-12-18 — Added "Redo explanation with AI" (with `Conciseness` & Confirmation Guard)
- **What changed:**
  - Added `REDO_EXPLANATION_PRESETS` (including `Simpler terms & analogy`, `Conciseness`, `Better visuals & diagrams`, `More concrete examples`, `Rethink from scratch`) and `buildRedoLessonPrompt()` in `apps/mobile/src/services/aiLessonService.ts`.
  - Added **Redo explanation with AI** in `apps/mobile/src/screens/LessonDetailScreen.tsx` supporting both **Redo with AI** (when an API key is connected) and **Copy Redo Prompt** + **Paste Updated JSON** (free mode), plus an `InlineConfirmCard` confirmation step (`Replace Current Explanation?`) before overwriting the lesson in-place (`same slug & category`, preserving folder, Journey links, and Feynman history).
  - Wired `existingSections`, `hasAiKey`, and `onLessonUpdated` in `apps/mobile/App.tsx`.
- **Verification:** `npm test` (`23/23` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3749` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-19 — Added 6-Style AI Prompt Blueprint Carousel with Wireframe Previews
- **What changed:**
  - Expanded `AiConversionMode` in `apps/mobile/src/schemas/lesson.ts` to 6 distinct modes (`enhance`, `concise`, `short`, `visuals`, `practice`, `exact`), added `LESSON_STYLE_PRESETS`, and tailored `buildLessonPromptTemplate()` instructions, allowed block lists, and example payloads for each mode (including strictly banning `micro_cards` in `visuals` mode).
  - Created `apps/mobile/src/components/visuals/StyleWireframePreview.tsx` rendering annotated monochrome skeleton/wireframe previews (`CARDS`, `FLOW`, `TIGHT`, `TABLE`, `TL;DR`, `MATRIX`, `COMPARE`, `FLASH`, `QUIZ`, `SIM`, `EXACT`) with a subtle `react-native-reanimated` pulse on the active card.
  - Replaced the 2-button `Lesson Style` toggle and hidden free-helper drawer in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx` with a horizontal swipeable 6-card Blueprint Carousel with direct 1-tap `Copy Prompt` buttons.
  - Added unit test assertions for all 6 prompt styles in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm test` (`23/23` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3750` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-19 — Added Forgot Password Flow (Brevo 6-Digit OTP)
- **What changed:**
  - **Backend (`apps/api/`):**
    - Added `reset_code_hash`, `reset_expires_at`, and `reset_attempts` to `User` (`entities.py`) and safe idempotent `ALTER TABLE users` migrations in `database.py`.
    - Refactored `apps/api/app/services/email_service.py` to share `_send_brevo_email` and added `send_password_reset_email`.
    - Added `POST /auth/forgot-password` (enumeration-safe generic `200`, sends 6-digit OTP if account exists) and `POST /auth/reset-password` (validates code/expiry/max 5 attempts, enforces password strength, updates password, marks email verified, returns fresh JWT tokens) in `schemas/auth.py`, `services/auth_service.py`, and `routers/auth.py`.
    - Added `test_forgot_and_reset_password_flow` in `apps/api/tests/test_auth_and_sync.py`.
  - **Mobile (`apps/mobile/`):**
    - Added `requestPasswordReset` and `resetCloudPassword` in `apps/mobile/src/services/cloudSyncService.ts`.
    - Added the **Forgot password?** link and inline 2-step reset flow (email → 6-digit code + new password + confirm password with eye toggles & strength pills) in `apps/mobile/src/screens/SettingsScreen.tsx`.
- **Verification:** `uv run pytest` (`4/4` passed), `npm test` (`23/23` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3750` modules bundled cleanly).
- **Next steps:** Deploy `apps/api` to Render (using your existing Brevo env vars) and run `--update` for the mobile OTA update.

## 2026-12-20 — Full Project Bug & Security Audit
- **What changed:**
  - **Security (`apps/api/app/services/auth_service.py`):** Fixed `POST /auth/verify-email` so calling it on an already-verified account returns `400 Bad Request` instead of issuing JWT tokens without checking the code or password. Added regression test in `apps/api/tests/test_auth_and_sync.py`.
  - **Timestamp safety (`apps/api/app/services/auth_service.py`):** Added `_parse_iso_utc()` helper for OTP expiry checks in `verify_user_email` and `reset_user_password` so naive or malformed timestamps cannot raise `500` errors.
  - **Sync batch deduplication (`apps/api/app/repositories/sync_repo.py`):** Added `_dedupe_by_key()` across all 6 `merge_*` functions to keep the newest record per key and prevent `IntegrityError` on duplicate IDs within a single `/sync` payload.
  - **Mobile SQLite sync safety (`apps/mobile/src/db/conceptRepository.ts`):** Updated `applySyncSnapshot()` to match existing sections by `id` or `name` and concepts by `id` or `slug`, preserving newer local rows and avoiding `INSERT OR REPLACE` foreign-key orphans.
  - **UI & state fixes (`apps/mobile/`):**
    - `SectionDetailScreen.tsx`: Reset `sortMode` back to `"custom"` when opening a folder without a saved sort preference (instead of leaking the previous folder's sort mode).
    - `LessonRenderer.tsx`: Removed `setIsPlaying(false)` side effect from inside `setScanCursor` updater in `CellMatrixView`.
    - `cloudSyncService.ts`: Generalized cold-start timeout message (`"Please try again."`).
    - Removed empty unused dead file `apps/mobile/src/services/folderOrganize.ts`.
- **Verification:** `uv run python -m compileall -q app tests` (exit 0), `uv run pytest -v` (`4/4` passed), `npm test` (`23/23` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3750` modules bundled cleanly).
- **Next steps:** Deploy `apps/api` to Render and run `--update` for the mobile OTA update when ready.

## 2026-12-21 — Performance & Industry-Standard Optimizations (Backend + Mobile)
- **What changed:**
  - **Backend (`apps/api/`):**
    - Eliminated N+1 `session.get()` queries in all 6 `merge_*` functions in `apps/api/app/repositories/sync_repo.py` by batch pre-fetching existing rows via `WHERE user_id = ? AND <key> IN (...)` (reducing 200+ round-trips on Postgres down to 1 query per table).
    - Added `GZipMiddleware(minimum_size=500)` in `apps/api/app/main.py` to compress `/sync` JSON payloads over mobile networks.
    - Tuned SQLAlchemy Postgres pool (`pool_size=5`, `max_overflow=10`, `pool_recycle=300`) and added idempotent composite indexes (`idx_synced_sections_user_deleted`, `idx_synced_concepts_user_deleted`, `idx_synced_feynman_attempts_user_concept`, `idx_synced_concept_links_user_deleted`) in `apps/api/app/core/database.py`.
  - **Mobile SQLite (`apps/mobile/src/db/conceptRepository.ts`):**
    - Added `PRAGMA synchronous = NORMAL;` alongside `WAL` mode for faster safe writes on Android.
    - Memoized `initDatabase()` promise to avoid redundant concurrent DDL/PRAGMA checks (resetting on error for retry safety).
    - Eliminated N+1 `SELECT` queries inside `applySyncSnapshot()` by pre-fetching lookup maps once per table inside the transaction.
  - **Mobile Rendering (`apps/mobile/src/components/`):**
    - Hoisted `FORMATTED_TEXT_REGEX` outside `FormattedText` and wrapped `LessonRenderer` in `React.memo` (`LessonRenderer.tsx`).
    - Wrapped `FolderCard` in `React.memo` and memoized `buildFolderPath()` with `useMemo` (`FolderCard.tsx`).
- **Verification:** `uv run python -m compileall -q app tests` (exit 0), `uv run pytest -v` (`4/4` passed), `npm test` (`23/23` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3750` modules bundled cleanly).
- **Next steps:** Deploy `apps/api` to Render and run `--update` for the mobile OTA update.

## 2026-12-21 — Fixed Due Feynman Review Notifications & Added Blueprint Step-by-Step Guide
- **What changed:**
  - Updated `syncSpacedReviewNotifications()` in `apps/mobile/src/services/reviewNotificationService.ts` to include lessons with `nextReviewAt === null` (matching `isReviewDue(null) === true`) and malformed dates in the due-today/tomorrow reminder bucket, and updated notification copy to mention **Feynman review**.
  - Clarified ON/OFF status text for **Due-Day Android Alerts** in `apps/mobile/src/screens/SettingsScreen.tsx`.
  - Added a 3-step **"How to use these prompts"** inline guide directly beneath the **Lesson Style Blueprints** carousel in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx` (visible for all users, explaining pick/copy -> paste into AI chat -> copy ` ```json ` reply & save).
- **Verification:** `npm test` (`23/23` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3750` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-21 — Fixed Gemini 404 Model Retries & Saved Feynman Follow-Up Answers
- **What changed:**
  - Updated `callGeminiJson()` in `apps/mobile/src/services/aiLessonService.ts` to record `404` models in `deadGeminiModels` so deprecated models (such as `gemini-2.5-flash-lite`) are skipped immediately instead of retried, and expanded candidate fallback scan from 5 to 8 ranked models.
  - Updated `apps/mobile/src/screens/FeynmanScreen.tsx` to track `followUpHistory` (`{ question, answer }[]`) across follow-up rounds and append each `Follow-up N — Q / A` cleanly into `feynmanNote` and `attempt.explanation` when saving the attempt (so follow-up answers appear in **Feynman Explanation History** with zero DB migration needed).
- **Verification:** `npm test` (`23/23` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3750` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-21 — Added Feynman "How do you implement this?" Field & Accurate Keyword Extraction
- **What changed:**
  - **Implementation recall (`apps/mobile/src/screens/FeynmanScreen.tsx`):** Added **"How do you implement this?"** on Step 2 with a persistent per-lesson **Not applicable** toggle (`app_meta` key `feynman_impl_na:<conceptId>`). Required either an implementation answer or **Not applicable** before **Check My Explanation** unlocks. Recorded `Implementation: ...` in saved attempts and displayed it on Step 3.
  - **Full lesson-digest AI grading (`apps/mobile/src/services/feynmanEngine.ts`, `apps/mobile/src/services/aiLessonService.ts`):** Added `buildLessonDigest()` so AI Gap Spotter and follow-up checks evaluate against real lesson content + both explanation and implementation answers.
  - **Accurate keywords (`apps/mobile/src/schemas/lesson.ts`, `apps/mobile/src/services/feynmanEngine.ts`, `FeynmanScreen.tsx`):** Added optional `keyTerms` to `ConceptSchema`, `UserImportConceptSchema`, and `buildLessonPromptTemplate()`. Upgraded `extractKeyConcepts()` to prefer explicit `keyTerms`, extract real `` `code` `` and `**bold**` technical terms (filtering generic headings like `"Why It Matters"` and `"Common Pitfalls"`), match across explanation + implementation, and hide offline keyword chips once AI feedback loads.
  - Added unit test coverage in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm test` (`24/24` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3750` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-21 — Replaced Redo Presets with Lesson Style Blueprints Carousel
- **What changed:**
  - Updated `buildRedoLessonPrompt()` and `refineLessonWithAi()` in `apps/mobile/src/services/aiLessonService.ts` to accept `mode?: AiConversionMode` (removing `REDO_EXPLANATION_PRESETS`), routing the selected Blueprint style directly into `buildLessonPromptTemplate()`.
  - Updated `apps/mobile/src/screens/LessonDetailScreen.tsx` to replace the old pill chips inside **Redo explanation with AI** with the horizontal **Lesson Style Blueprints** carousel (`LESSON_STYLE_PRESETS` + `StyleWireframePreview` + 1-tap `Copy Prompt` per card), while keeping the optional note box, `Redo with AI`, `Copy Redo Prompt`, `Paste Updated JSON`, raw JSON box, `Preview & Replace from Box`, and `InlineConfirmCard` confirmation guard.
- **Verification:** `npm test` (`24/24` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3750` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-22 — Added Dedicated Smart Folder Multiple-Choice Quiz & Saved Quiz Sessions
- **What changed:**
  - Created `apps/mobile/src/services/folderQuizService.ts` with strict Zod schemas (`QuizDifficultySchema`, `FolderQuizModeSchema`, `FolderQuizQuestionSchema`), `clampQuizCount` (`1–50`), `buildFolderQuizDigest()`, `buildFolderQuizPrompt()` (embedding actual folder lesson digests with tailored **Easy / Medium / Difficult / Mixed** criteria), `parseFolderQuizJson()`, and `buildOfflineFolderQuiz()`.
  - Added `saved_quizzes` SQLite table (sync-ready with `id`, `updated_at`, `deleted_at`, `is_custom_override`) and CRUD helpers (`listSavedQuizzes`, `saveFolderQuiz`, `updateSavedQuizScore`, `deleteSavedQuiz`) in `apps/mobile/src/db/conceptRepository.ts`.
  - Added `generateFolderQuizWithAi()` in `apps/mobile/src/services/aiLessonService.ts`.
  - Created `apps/mobile/src/components/lessons/FolderQuizCard.tsx` (`FolderQuizSetupCard` + `FolderQuizRunner`) with folder picker, `Easy / Medium / Difficult / Mixed` selector, `10 / 15 / 20 / Custom (1–50)` count, in-app AI generation, **Copy Quiz Prompt** + **Paste Quiz JSON**, instant offline quiz, instant per-question feedback with explanation & source lesson tag, summary with difficulty breakdown + **Lessons to Review** + **Retry Missed**, **Save Quiz Session**, and **Saved Quiz Sessions** list with **Retake** & inline-confirmed **Delete**.
  - Wired into `apps/mobile/src/screens/PracticeScreen.tsx` and `apps/mobile/App.tsx`.
  - Enabled `"allowImportingTsExtensions": true` in `apps/mobile/tsconfig.json` and added unit tests in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm test` (`25/25` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3752` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-22 — Switched Due Badges & Notifications to Option A (Opt-In via First Review)
- **What changed:**
  - Updated `isReviewDue()` in `apps/mobile/src/services/feynmanEngine.ts` to return `false` when `nextReviewAt` is `null` or invalid, so newly added / unread lessons never show `DUE` badges until the user completes their first Feynman/Cloze review.
  - Updated `syncSpacedReviewNotifications()` in `apps/mobile/src/services/reviewNotificationService.ts` to skip lessons with `nextReviewAt === null` so notifications only fire for lessons actively in spaced repetition.
  - Added assertion `assert.equal(isReviewDue(null, baseDate), false)` in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm test` (`25/25` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3752` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-22 — Improved "Not Applicable" Button UX & Friendly AI Error Messages
- **What changed:**
  - Updated `apps/mobile/src/screens/FeynmanScreen.tsx` to replace the tiny `Not applicable` pill with a clear full-width `Button` (`"Not applicable to this concept"` / `"Not applicable (Tap to add implementation)"`) and added a 1-line helper hint when `Check My Explanation` is disabled until implementation is filled or marked N/A.
  - Added `formatFriendlyAiError()` in `apps/mobile/src/services/aiLessonService.ts` and wired it into `runJsonPromptWithFallback()` so raw API quota/rate-limit/key/timeout dumps are converted into short, actionable user-friendly messages.
- **Verification:** `npm test` (`25/25` passed), `npm run typecheck` (`0` errors), `npx expo export --platform android` (`3752` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-22 — Locked Follow-Up Input During AI Check
- **What changed:** Set `editable={!loadingAi}` and dimmed opacity when loading on the beginner follow-up `Input` in `apps/mobile/src/screens/FeynmanScreen.tsx` so users cannot edit their answer while the AI check is running.
- **Verification:** `npm test` (`25/25` passed), `npm run typecheck` (`0` errors).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-23 — Cold-Recall Feynman Flow for Due Reviews & Notification Tap Routing
- **What changed:**
  - Tagged scheduled spaced-repetition notifications with `data: { action: "start_due_review" }` in `apps/mobile/src/services/reviewNotificationService.ts`.
  - Wired `Notifications.getLastNotificationResponseAsync()` and `Notifications.addNotificationResponseReceivedListener()` in `apps/mobile/App.tsx` so tapping a due reminder notification jumps straight into the Due Feynman review queue once the library loads.
  - Updated `SectionDetailScreen`'s `onOpenConcept` in `apps/mobile/App.tsx` so tapping a `DUE` lesson inside a folder launches Feynman Mode directly (widened `feynmanReturnTo` to `"home" | "section" | "detail"` so exiting returns to the folder).
  - Updated `apps/mobile/src/screens/FeynmanScreen.tsx` to skip Step 1 Warm-Up on `DUE` reviews (`warmUp && !isDueReview`) so Day 3+ reviews open straight on the blank **Cold Recall** explanation screen, and added a subtle **"View Notes Anyway"** ghost button (`onViewNotes`) if the user wants to open the full lesson notes.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`25/25` passed), `npx expo export --platform android` (`3752` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.

## 2026-12-23 — Productivity Study Clock, Background Notification Bar & Hours Record
- **What changed:**
  - **Schemas & 1:1 Cloud Sync:** Added `apps/mobile/src/schemas/clock.ts` (`ClockSessionSchema`, `ActiveClockStateSchema`, `PomodoroConfigSchema`), `SyncedClockSession` in `apps/api/app/models/entities.py`, `SyncClockSessionPayload` in `apps/api/app/schemas/sync.py`, and last-write-wins merge/list helpers in `apps/api/app/repositories/sync_repo.py` and `apps/api/app/services/sync_service.py`.
  - **Drift-Free Clock Engine & Upper Notification Bar:** Created `apps/mobile/src/services/clockEngine.ts` (wall-clock elapsed/remaining math, Pomodoro focus/break transitions, analytics rollups, streak, 7D/30D bar series, folder/lesson breakdowns) and `apps/mobile/src/services/clockNotificationService.ts` (OTA-ready silent ongoing status-bar notification with `Pause`/`Resume`/`Finish & Save` actions + exact `DATE` alarm channel for countdown completion).
  - **SQLite Persistence:** Added `clock_sessions` table + index, active clock/Pomodoro config persistence, CRUD helpers, and delta sync export/apply in `apps/mobile/src/db/conceptRepository.ts`.
  - **UI & Cross-Screen Wiring:** Created `apps/mobile/src/screens/ClockScreen.tsx` (Stopwatch, Countdown, customizable Pomodoro, task title + optional Folder/Lesson linking, Study Record dashboard with KPI cards, `+ Log Past Study Time`, editable/soft-deletable history), `apps/mobile/src/components/visuals/StudyBarChart.tsx`, and `apps/mobile/src/components/ui/MiniTimerBar.tsx`. Wired into `App.tsx`, `HomeScreen.tsx` (header Clock icon with active dot), `SectionDetailScreen.tsx` (`Focus` button + `Studied Xh Ym` badge), `LessonDetailScreen.tsx` (`Focus` button + `Studied Xh Ym` badge), and `DateDialModal.tsx` (recorded daily study time card).
  - **Tests:** Added unit test coverage in `apps/mobile/src/__tests__/lessonPipeline.test.mts` and `test_clock_sessions_delta_sync` in `apps/api/tests/test_auth_and_sync.py`.
- **Verification:**
  - Mobile: `npm run typecheck` (`0` errors), `npm test` (`26/26` passed), `npx expo export --platform android` (`3758` modules bundled cleanly).
  - Backend: `uv run pytest -v` (`5/5` passed).
- **Next steps:** Deploy `apps/api` to activate cross-device clock session sync in the cloud, and run `--update` for the mobile OTA update.

## 2026-12-23 — Clock Feature Bug Audit & Fixes (9 Issues Resolved)
- **What changed:**
  - **Spaced review notification wipeout (`reviewNotificationService.ts`):** Scoped cancellation to `spaced_review_*` identifiers instead of `cancelAllScheduledNotificationsAsync()`, so active Study Clock alarms are never canceled when lessons load or update.
  - **Non-scrolling lesson picker (`ClockScreen.tsx`):** Replaced clipped `<View className="gap-1.5 max-h-44">` with `<ScrollView nestedScrollEnabled style={{ maxHeight: 196 }}>`.
  - **Manual study date shift & invalid dates (`ClockScreen.tsx`):** Added strict `YYYY-MM-DD` round-trip validation (rejecting e.g. `2026-02-31`) and anchored `startedAt`/`endedAt` within the chosen local day so 12h+ logs never drift onto the previous date.
  - **Cold-start auto-complete & pause-aware `endedAt` (`App.tsx`):** Added an immediate completion check after `loadLibrary()` restores a running timer past `00:00`, and computed `exactCompletionMs = segmentStartedAtMs + (targetDurationMs - accumulatedMs)` so paused countdowns record the true finish time.
  - **Missing Lesson pickers (`ClockScreen.tsx`):** Added optional Lesson chip pickers to both **Log Past Study Time** and **Edit Session** inline cards.
  - **Exact Android timer alarms (`clockNotificationService.ts`):** Added `delivery: "alarmClock"` on Android countdown `DATE` triggers so Doze mode doesn't delay alarms.
  - **Midnight rollover (`ClockScreen.tsx`, `App.tsx`):** Keyed analytics and date grouping off `toLocalDateKey(clockNowMs)` so `Today`, `Streak`, and charts roll over cleanly at midnight.
  - **Numeric input sanitization & `<10s` hint (`ClockScreen.tsx`):** Stripped non-digit characters across all duration inputs and added a helper hint when Countdown `< 10s`.
  - **160-char title guard (`clockEngine.ts`, `conceptRepository.ts`):** Clamped session titles to `160` chars to match `ClockSessionSchema`, preventing oversized titles from being dropped on load.
  - Added regression assertion for 160-char clamping in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed), `npx expo export --platform android` (`3758` modules bundled cleanly).
- **Next steps:** Run `--update` to publish the OTA update.

## 2026-12-23 — Added Stopwatch Continue (Same-Day Merge & Midnight Split)
- **What changed:**
  - Extended `ActiveClockStateSchema` in `apps/mobile/src/schemas/clock.ts` with optional `continueSessionId` and `continueBaseSeconds`.
  - Added `splitElapsedByLocalDay()` in `apps/mobile/src/services/clockEngine.ts` so sessions crossing midnight split proportionally across local calendar days.
  - Added `extendClockSession()` in `apps/mobile/src/db/conceptRepository.ts` to add elapsed seconds into an existing same-day session row.
  - Wired `handleContinueStopwatch()` and day-split/merge save logic in `apps/mobile/App.tsx`.
  - Added **"Continue Today's Stopwatch"** / **"Last Stopwatch (New Day)"** quick card on the Timer tab, **`Continue`** button on every `STOPWATCH` history card, and **`Continuing from MM:SS...`** text above the ticking `00:00` counter in `apps/mobile/src/screens/ClockScreen.tsx`.
  - Added regression assertions for `splitElapsedByLocalDay()` in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed), `npx expo export --platform android` (`3758` modules bundled cleanly).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Fixed JSON Paste UI Freeze, Detection & Live Notification Elapsed Time
- **What changed:**
  - **Isolated 1s timer ticks (`App.tsx`, `MiniTimerBar.tsx`, `ClockScreen.tsx`):** Removed the root `setClockNowMs(Date.now())` 1-second interval in `App.tsx` (which re-rendered `ImportLessonSheet` and large multiline `<Input>` JSON text every second, freezing the JS thread while scrolling still ran natively). Moved 1-second ticks locally into `MiniTimerBar` and `ClockScreen`, and used a single targeted `setTimeout` in `App.tsx` for countdown/Pomodoro completion.
  - **O(n) JSON detection & extraction (`apps/mobile/src/schemas/lesson.ts`):** Replaced backtracking/lazy fence regexes in `extractJsonObject()` and `looksLikeLessonJsonPayload()` with `indexOf`/`lastIndexOf` fence scanning so large JSON with inner ` ``` ` code blocks or short intro text is reliably detected without freezing.
  - **Live elapsed/remaining notification text (`clockNotificationService.ts`, `App.tsx`):** Updated the ongoing notification body to display live elapsed/remaining duration (e.g., `1h 04m elapsed · Started 4:42 PM`) and refreshed it every 60 seconds while the timer is running.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed), `npx expo export --platform android` (`3758` modules bundled cleanly).
- **Next steps:** Run `--update` to publish via OTA. (True 1-second OS chronometer ticking inside the Android notification shade requires a native `setUsesChronometer(true)` rebuild.)

## 2026-12-23 — Hardened JSON Detection & Added Manual "Use as JSON" Escape Hatch
- **What changed:**
  - Updated `looksLikeLessonJsonPayload()` in `apps/mobile/src/schemas/lesson.ts` to strip invisible BOM/zero-width characters, accept escaped quotes (`\"blocks\": [`), and detect lesson JSON even when surrounded by longer intro/outro text (when `{...}` accounts for >= 50% of the paste or starts within 320 chars).
  - Added `forceJsonMode` + visible **`Use as JSON`** button in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx` whenever pasted text contains `{` and `}`, so users can always switch to JSON import mode manually.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Fixed Android Keyboard Clipboard Paste Composing-Span Stall
- **What changed:** Disabled `autoCorrect`, `spellCheck`, and `autoCapitalize` on the multiline import `<Input>` in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx` and added an `onEndEditing` fallback sync so Android keyboard clipboard pastes commit immediately instead of waiting for a long-press/selection event.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Fixed Cut-Off Edit Button & Android Clipboard Paste Desync
- **What changed:**
  - **2-row lesson header (`apps/mobile/src/screens/LessonDetailScreen.tsx`):** Moved the folder badge and `Studied Xh Ym` badge onto a wrapping row below `Back` / `Focus` / `Edit`, so long folder names like `"Database Optimizations"` never push `Edit` off the right edge.
  - **`onSelectionChange` clipboard sync (`apps/mobile/src/components/lessons/ImportLessonSheet.tsx`):** Detects when Android keyboard clipboard paste advances `selection.end` past `draft.content.length` without flushing `onChangeText`, and pulls the clipboard immediately via `Clipboard.getStringAsync()` so `JSON DETECTED`, `Clear`, and `Auto: <Folder>` appear immediately without long-pressing.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Added "Check for App Updates" in Settings
- **What changed:**
  - Added an **App Updates** card at the bottom of `apps/mobile/src/screens/SettingsScreen.tsx` showing the installed `releaseLabel` and `version`, a **`Check for App Updates`** button calling `checkForOtaUpdate()`, inline status feedback (`UP TO DATE` / `UPDATE READY`), and an **`Install <label>`** button wired to `onUpdateFound` in `apps/mobile/App.tsx`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Added `onContentSizeChange` Fallback for Android Clipboard Bar Paste
- **What changed:** Added an `onContentSizeChange` check to the multiline `<Input>` in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx` so when tapping an item in the Android keyboard clipboard bar expands the box height past `120px` while `draft.content` is empty (skipping both `onChangeText` and `onSelectionChange`), it pulls the clipboard immediately via `Clipboard.getStringAsync()`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Folder Delete Return, Sticky Edit Bar, Multi-Select, Sort Fix & Code Breakdown Prompt
- **What changed:**
  - **Delete returns to folder (`apps/mobile/App.tsx`):** Updated `handleDeleteConcept()` to return to the deleted lesson's folder (`mode = "section"`) instead of jumping back to root.
  - **Sticky Save & Delete bar (`apps/mobile/src/screens/EditLessonScreen.tsx`):** Pinned `Cancel`, `Delete` (with inline confirmation card), and `Save` in a fixed top bar outside `KeyboardScrollView` so they stay visible while scrolling.
  - **Long-press multi-select & bulk delete (`apps/mobile/src/screens/SectionDetailScreen.tsx`, `App.tsx`):** Added long-press multi-select with checkboxes, `Select All` / `Clear` / `Cancel`, and inline-confirmed bulk soft-delete (`handleBulkDeleteConcepts`).
  - **Oldest/Newest sort fix (`apps/mobile/src/screens/SectionDetailScreen.tsx`):** Added in-memory `folderSortCache` to eliminate the 1-frame flash back to `Custom` when returning to a folder, and replaced the `sortOrder` tie-breaker in `oldest`/`newest` with `title` then `id` so `Oldest` never mirrors `Custom`.
  - **Line-by-line Code Breakdown AI prompt (`apps/mobile/src/schemas/lesson.ts`, `apps/mobile/src/components/visuals/StyleWireframePreview.tsx`):** Added `"code"` (`Code Breakdown` / `LINE BY LINE`) blueprint for step-by-step code snippet/file walkthroughs using `step_timeline`, `micro_cards`, `callout_card`, and `predict_output`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed), `npx expo export --platform android` (`3759` modules bundled cleanly).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Fixed Stuck Gap / Unclickable Lesson Cards on Back Navigation
- **What changed:** Removed nested per-card `entering={FadeInDown.delay(...)}` animations inside `apps/mobile/src/screens/SectionDetailScreen.tsx` (Reanimated 4 + Fabric race with parent `FadeInRight` could leave cards invisible/offset and unclickable after pressing Back).
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Return to Date Dial or All Schedules After Feynman Review
- **What changed:**
  - Added `initialViewMode` and passed `sourceView` (`"dial" | "list"`) through `onStartReviewForDate` and `onStartFeynmanConcept` in `apps/mobile/src/components/visuals/DateDialModal.tsx`.
  - Widened `feynmanReturnTo` to include `"dateDial"` and added `dateDialInitialView` state in `apps/mobile/App.tsx`, so completing or exiting a Feynman session launched from Date Dial or All Schedules returns directly to that exact view instead of the lesson's folder.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Added 1-Tap Clipboard JSON Auto-Detect Banner in Add Lesson
- **What changed:** Added an automatic clipboard check on mount and `AppState` resume in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx` that shows a prominent **"Lesson JSON found in clipboard · Paste JSON"** banner whenever the clipboard holds valid lesson JSON and the input box is empty, completely bypassing Samsung Keyboard's `TextInput` clipboard suggestion pill quirk.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-23 — Exact `H:MM` Study Durations, Pomodoro Completion Sound & Folder Return on Complete
- **What changed:**
  - Updated `formatStudyDuration()` and `formatClockHoursShort()` in `apps/mobile/src/services/clockEngine.ts` to always display exact `H:MM` (e.g., `3:00`, `1:30`, `0:45`).
  - Added `fireClockCompletionChime()` in `apps/mobile/src/services/clockNotificationService.ts` and triggered it on auto-complete inside `apps/mobile/App.tsx` so Pomodoro focus/break and Countdown completions play an audible alarm + vibration even when the app is open.
  - Updated `handleToggleDone()` in `apps/mobile/App.tsx` to return to the completed lesson's folder (`mode = "section"`) instead of jumping back to root.
  - Updated the corresponding assertion in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`26/26` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-24 — Unified App-Wide Navigation History Stack
- **What changed:**
  - Created pure, unit-tested `apps/mobile/src/services/navStack.ts` (`NavEntry`, `pushNavEntry` with duplicate-top dedupe, `popNavEntry`, `patchTopNavEntry`, `replaceTopNavEntry`, `stripDeletedLessonEntries`, `createHomeEntry`, `createTabEntry`).
  - Refactored `apps/mobile/App.tsx` to replace all 5 ad-hoc return states (`settingsReturnTo`, `importReturnTo`, `feynmanReturnTo`, `clockReturnTo`, `dateDialInitialView`) with a single `navStack` source of truth (verified 0 stray `setMode`/`setSelectedSlug`/`setActiveSectionName` calls remain).
  - Wired `onTabChange` on `apps/mobile/src/screens/ClockScreen.tsx` and `onViewModeChange` on `apps/mobile/src/components/visuals/DateDialModal.tsx` so sub-tabs (`Timer`/`Record`, `Date Dial`/`All Schedules`) are preserved across Back navigation.
  - Preserved draft-retention when jumping from `FeynmanScreen` or `EditLessonScreen` to `Settings`, clean bottom-dock tab resets (hardware Back returns to Home first), chained lesson history (`Lesson A → Lesson B → Back → Lesson A`), `Import → Save` replacement (`Back` returns to caller), and safe stripping of deleted lessons.
  - Added comprehensive unit test in `apps/mobile/src/__tests__/lessonPipeline.test.mts`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`27/27` passed), `npx expo export --platform android` (`3760` modules bundled cleanly).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-25 — Added Loading Animation & Non-JSON Feedback on Paste in Add Lesson
- **What changed:** Added `pasteCheckState` (`idle` / `checking` / `json` / `notes`) in `apps/mobile/src/components/lessons/ImportLessonSheet.tsx`. Whenever a paste (15+ chars) lands in the box, it immediately shows a monochrome `ActivityIndicator` badge (`CHECKING...`) and inline message (`Checking if pasted text is a lesson JSON...`), then resolves to `JSON DETECTED` or a clear `"Not a lesson JSON — treated as plain notes..."` message.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`27/27` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-25 — Added "Recently Added" Lessons Section on Home / Folders Page
- **What changed:** Added a left-aligned **`RECENTLY ADDED`** section above the folder cabinet in `apps/mobile/src/screens/HomeScreen.tsx` showing the latest 3 added/updated lessons across all folders, with each lesson's title and folder name (`lesson.category`) right underneath. Hidden while searching.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`27/27` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-25 — Fixed Practice Card Layout Bugs & Async Paste-Checking Spinner
- **What changed:**
  - **Practice / Folder Quiz layout (`FolderQuizCard.tsx`, `PracticeScreen.tsx`):** Added `flex-1` to card header titles and `shrink-0` wrappers around badges so `"2 LESSONS"` and `"447 READY"` never get cramped or clipped. Converted the 4-column Difficulty selector into a clean **2×2 grid** with `numberOfLines={1}` so `"Application"` and `"Easy → Hard"` never wrap mid-word. Fixed singular/plural `"1 LESSON"` vs `"2 LESSONS"`.
  - **Non-blocking paste spinner (`ImportLessonSheet.tsx`):** Moved `detectedJson` and `jsonSuggestedFolder` out of synchronous `useMemo` into state, so `CHECKING...` paints immediately **before** JSON parsing runs inside `setTimeout(..., 60)` instead of appearing after the synchronous parse finished.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`27/27` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-26 — Friendly Lesson JSON Errors, Auto-Clear Stale Errors & Paste Spinner/Hint Fixes
- **What changed:**
  - **Friendly Zod error formatting & flow recovery (`apps/mobile/src/schemas/lesson.ts`):** `normalizeFlexibleLessonJson()` now reports the exact invalid block type/field instead of silently dropping all blocks and throwing a raw Zod `[ { "code": "too_small" } ]` array dump, and auto-trims `flow_diagram` blocks with > 6 nodes to the first 6 valid nodes.
  - **Auto-clear stale errors (`apps/mobile/src/components/lessons/ImportLessonSheet.tsx`):** Cleared `error` whenever the pasted text changes (`onChangeText`, `onChange`, `onContentSizeChange`, `onSelectionChange`, `onEndEditing`, `Use as Notes`/`Use as JSON`), and added `formatFriendlyImportError()` so raw Zod JSON arrays are never displayed.
  - **Spinner duration & Samsung Keyboard paste handling (`ImportLessonSheet.tsx`):** Added native `onChange` listener alongside `onChangeText`, increased the paste-checking indicator window from `60ms` to `240ms` so it is clearly visible, and added a concise empty-state tip recommending the **`Paste`** button (or clipboard banner) on Samsung Keyboard.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`27/27` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-26 — Fixed Slug Collision Overwriting Previously Saved Lessons on Add Lesson
- **What changed:**
  - Added `allowOverwrite?: boolean` to `saveCustomConcept()` in `apps/mobile/src/db/conceptRepository.ts`. When `allowOverwrite === false`, it checks existing slugs (including soft-deleted rows) and appends `-2`, `-3`, etc. so every new lesson creates a distinct row and never overwrites or redirects to an older lesson.
  - Passed `allowOverwrite: false` from `importConceptJson()` (`conceptRepository.ts`), `handleSaveOffline()`, and `handleSaveAiDraft()` (`apps/mobile/src/components/lessons/ImportLessonSheet.tsx`), while keeping `allowOverwrite: true` (default) for in-place **Redo explanation with AI** updates in `LessonDetailScreen.tsx`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`27/27` passed).
- **Next steps:** Run `--update` to publish via OTA.

## 2026-12-26 — Removed Silent Clipboard Auto-Overwrite That Duplicated Old Lessons
- **What changed:**
  - Removed the `onContentSizeChange` and `onSelectionChange` `Clipboard.getStringAsync()` auto-overwrite handlers from `apps/mobile/src/components/lessons/ImportLessonSheet.tsx`. Those handlers had been silently replacing newly pasted text (e.g., from Samsung Keyboard clipboard history or before `onChangeText` flushed) with the older OS clipboard item (`APM & Performance Observability`), which `v1.1.46` then saved as a duplicate `#4` row.
  - Moved the misplaced Samsung Keyboard `Tip:` line out of the badge row so it sits cleanly below `<Input>`.
  - Verified `Clipboard.getStringAsync()` now runs only for the optional banner hint and explicit **`Paste`** button tap.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`27/27` passed).
- **Next steps:** Run `--update` to publish via OTA, and delete the duplicate `#4 APM & Performance Observability` card.


## 2026-12-27 — Optimized Journey Page Performance, Virtualization & Navigation
- **What changed:**
  - **Windowed DAG Virtualization & Floating Preview Dock (`apps/mobile/src/screens/JourneyScreen.tsx`, `apps/mobile/src/components/visuals/flowLayout.ts`):**
    - Quantized `ScrollView` offset into `180px` buckets (`+420px` overscan) and added `filterLayoutViewport()` so only nodes and edges intersecting the active viewport are mounted.
    - Replaced the full-height multi-thousand-pixel `<Svg>` surface with a sliding viewport-sized `<Svg>` aligned on `18px` dot-grid boundaries (`translate(0, -svgWindowTop)`).
    - Split `StaticJourneyEdge` (zero Reanimated subscriptions) from `AnimatedJourneyEdge` (mounted only for tapped node connections; `dashOffset` animation cancels immediately when idle).
    - Memoized `JourneyNodeCard` with precomputed metadata and removed heavy per-card Android `elevation` shadows across mastered nodes; initialized `canvasWidth` synchronously via `useWindowDimensions()`; cached computed layouts in a 12-entry LRU map.
    - Added **Smart Default Scope** (`pickDefaultJourneyFolder` opens the most recently updated folder when `concepts.length > 30`, keeping `All Folders (N)` 1 tap away), a quick **Search / Jump-to-Node** input, and a **Floating Bottom Preview Dock** positioned above the bottom nav bar.
  - **Graph & Layering Engine (`apps/mobile/src/services/journeyGraph.ts`, `apps/mobile/src/components/visuals/flowLayout.ts`):**
    - Added `WeakMap` token caching + inverted-index overlap counting in `buildOfflineJourneyEdges`, `adj.has(to)` cycle short-circuiting in `sanitizeJourneyEdges`, and skipped offline edge generation when SQLite cached AI edges exist.
    - Upgraded `buildSmartLayers()` to $O(V + E)$ Kahn topological longest-path layering with index pointer iteration and cycle-breaking.
  - **Tests (`apps/mobile/src/__tests__/lessonPipeline.test.mts`):** Added unit test covering `pickDefaultJourneyFolder()`, 300-node DAG layout speed/correctness, and `filterLayoutViewport()` window culling.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`28/28` passed), `npx expo export --platform android` (`3760` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.


## 2026-12-28 — Offline vs Slow-Internet AI Detection, Saved Drafts, In-Place AI Review Upgrade & Pending Queue
- **What changed:**
  - **Offline fail-fast & shared timeout budget (`apps/mobile/src/services/feynmanEngine.ts`, `apps/mobile/src/services/aiLessonService.ts`):**
    - Added `classifyAiNetworkError()` (`"offline" | "timeout" | null`) and distinct user-facing messages for no internet vs slow internet.
    - Updated `runJsonPromptWithFallback()`, `listRankedGeminiModels()`, and all 4 provider callers (`Gemini`, `OpenAI`, `Claude`, `OpenRouter`) to share a single `deadlineMs` (`15s` total budget for Feynman Gap Spotter & Follow-Up) and fail fast immediately without cascading retries when offline or out of time budget.
  - **Zero-migration draft & AI-skip persistence (`apps/mobile/src/services/feynmanEngine.ts`, `apps/mobile/src/db/conceptRepository.ts`):**
    - Added `AI_REVIEW_SKIPPED_MARKER = "skipped"`, `isAttemptPendingAiReview()`, `isAttemptAiSkipped()`, and `FeynmanDraft` serialization/parsing helpers.
    - Added `updateFeynmanAttemptAiReview()`, `skipFeynmanAttemptAiReview()`, `listPendingAiFeynmanItems()`, `deleteAppMeta()`, and `get/save/clearFeynmanDraft()` backed by `app_meta` and existing `feynman_attempts` columns (100% OTA & cloud-sync compatible).
  - **In-place AI upgrade & "No AI Needed" controls (`apps/mobile/src/components/visuals/FeynmanHistoryFlow.tsx`, `apps/mobile/src/screens/LessonDetailScreen.tsx`):**
    - Offline attempts now show **`Inspect with AI & Get Follow-Up`** (upgrades that exact attempt in-place from `OFFLINE X/5` to `AI X/5` and opens an inline Beginner Follow-Up input that appends Q&A onto the same record) alongside **`No AI Needed — Keep Offline Only`** (marks `ai_provider = "skipped"`, shows quiet `Offline Only` badge with a `Run AI Anyway` link if ever reconsidered).
  - **Auto-saved offline drafts & Save Draft & Exit (`apps/mobile/src/screens/FeynmanScreen.tsx`, `apps/mobile/App.tsx`):**
    - Auto-saves Feynman progress (`350ms` debounce) to SQLite, restores it on reopen with a `Clear` link, preserves follow-up answers on network failures with **`Retry Follow-Up Answer`**, adds **`Save Draft & Exit (Review When Online)`** on Step 3 AI errors, and clears drafts once rated/saved.
  - **Pending AI Reviews queue (`apps/mobile/src/screens/PracticeScreen.tsx`, `apps/mobile/App.tsx`):**
    - Added a **`Pending AI Reviews`** card listing saved drafts (`Resume Draft & Run AI`) and unreviewed offline attempts (`Inspect with AI` jumping directly to that exact attempt in History + `No AI Needed` to dismiss directly).
  - **Tests (`apps/mobile/src/__tests__/lessonPipeline.test.mts`):** Added unit tests for `classifyAiNetworkError`, `isAttemptPendingAiReview`, `isAttemptAiSkipped`, and `FeynmanDraft` round-trip/validation.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`29/29` passed), `npx expo export --platform android` (`3760` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.


## 2026-12-29 — Project-Wide Performance, Algorithm & Database Optimizations
- **What changed (100% behavior-preserving):**
  - **SQLite (`apps/mobile/src/db/conceptRepository.ts`, `apps/mobile/App.tsx`):**
    - Enabled `PRAGMA cache_size = -16000;` (16 MB page cache) and `PRAGMA temp_store = MEMORY;`.
    - Added composite indexes `idx_concepts_deleted_sort` (`concepts(deleted_at, is_custom_override DESC, updated_at DESC)`) and `idx_feynman_attempts_pending` (`feynman_attempts(deleted_at, ai_clarity_score, created_at DESC)`).
    - Added `parsedConceptCache` inside `rowToConcept()` keyed by row signature (invalidated on mutation/sync) to skip redundant `JSON.parse` + Zod validation across unchanged concepts during list refreshes.
    - Added atomic `softDeleteConceptsBatch()` (single transaction with chunked parameterized `IN (...)`) and wired `handleBulkDeleteConcepts()` in `App.tsx` to use it plus a `Set` lookup and `conceptBySlug` `Map`.
  - **FastAPI Backend (`apps/api/app/core/database.py`, `apps/api/app/repositories/sync_repo.py`):**
    - Added composite indexes `idx_synced_progress_user_concept`, `idx_synced_journey_graphs_user_scope`, and `idx_synced_clock_sessions_user_deleted`.
    - Added `_chunked()` (`500` items/query) + shared `_fetch_existing_by_keys()` helper across all 7 `merge_*` functions to stay safe against bind-parameter limits and deduplicate prefetch queries.
    - Added `@lru_cache(maxsize=2048)` to `_parse_iso()` so repeated timestamp comparisons during sync dedupe/merge don't re-parse ISO strings.
  - **Algorithms & Parsing (`apps/mobile/src/services/practiceEngine.ts`, `feynmanEngine.ts`, `clockEngine.ts`, `HomeScreen.tsx`, `SectionDetailScreen.tsx`, `DateDialModal.tsx`):**
    - Eliminated $O(N^2)$ `list.some(...)` / `items.some(...)` and `bucket.shift()` inside `buildInterleavedDrill()` and `buildClozeCards()`.
    - Added $O(N)$ zero-shuffle, zero-allocation `countAvailableDrillItems()` and `countAvailableClozeItems()` wired into `PracticeScreen.tsx` (with parity assertions in `lessonPipeline.test.mts`).
    - Hoisted inline regex literals to module scope in `feynmanEngine.ts`.
    - Replaced `recentLessons` full sort in `HomeScreen.tsx` with a single $O(N)$ top-3 selection pass.
    - Applied Schwartzian transform (`Date.parse` once per record) in `SectionDetailScreen.tsx` and `clockEngine.ts`.
    - Hoisted `tomorrowKey` out of `.map()` and reused `scheduleMap` (`O(1)`) for `focusedDueConcepts` in `DateDialModal.tsx`.
  - **Rendering & Animations (`LessonRenderer.tsx`, `FeynmanHistoryFlow.tsx`, `BuildingBlocksFlowCanvas.tsx`, `StyleWireframePreview.tsx`):**
    - Wrapped `FormattedText` in `React.memo`.
    - Stopped unnecessary continuous `withRepeat` animations when idle (`attempts.length <= 1`, `pickedIds.length <= 1`, `!active`) and added `cancelAnimation()` cleanup on unmount across all three components.
- **Verification:**
  - Backend: `uv run python -m compileall -q app tests` (exit `0`), `uv run pytest -v` (`5/5` passed).
  - Mobile: `npm run typecheck` (`0` errors), `npm test` (`29/29` passed), `npx expo export --platform android` (`3760` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.


## 2026-12-30 — Informative Missed Feynman Rollover Notices, Backlog-First Queue & Overdue Notifications
- **What changed:**
  - **Overdue helpers & backlog-first queue (`apps/mobile/src/services/feynmanEngine.ts`, `apps/mobile/App.tsx`):**
    - Added DST-safe `getOverdueDays()`, `formatShortDueDate()`, `formatMissedRolloverLabel()` (`"Missed yesterday · Moved to today"`, `"Missed 2 days ago · Moved to today"`, `"Missed 5d ago (Dec 25) · Moved to today"`), `sortDueConceptsOldestFirst()`, `summarizeMissedRollover()`, and `buildReviewNotificationCopy()`.
    - Updated `handleStartDueTodayQueue()` and `handleStartReviewForDate()` in `App.tsx` to order due queues oldest missed first, then freshly due today (SM-2 scheduling unchanged).
  - **In-app rollover visibility (`DateDialModal.tsx`, `SectionDetailScreen.tsx`, `PracticeScreen.tsx`, `JourneyScreen.tsx`, `FeynmanScreen.tsx`):**
    - **Date Dial & All Schedules:** Shows missed count on Today's dial, adds a **`ROLLED OVER TO TODAY`** summary banner + per-card missed labels + oldest-first ordering on Today, and shows a *"missed lessons moved to Today"* list + **`Jump to Today`** button when tapping past dates that had uncompleted reviews.
    - **Folders, Practice, Journey & Feynman:** Replaced generic `"Due for review"` with the exact missed-rollover label on overdue cards, added rollover summary + subtitles in Practice's **Spaced Repetition Schedule**, showed the label on Journey's bottom preview dock, and displayed it in the Feynman session header.
  - **Android notifications (`apps/mobile/src/services/reviewNotificationService.ts`):**
    - Updated notification copy to distinguish missed-earlier lessons moved to today from freshly due lessons using `buildReviewNotificationCopy()`.
    - Pre-scheduled `+1d` and `+2d` overdue follow-up nudges merged with any real reviews on those days so missed lessons keep reminding even if the app isn't opened that day.
  - **Tests (`apps/mobile/src/__tests__/lessonPipeline.test.mts`):** Added unit test covering `getOverdueDays`, `formatMissedRolloverLabel`, `sortDueConceptsOldestFirst`, `summarizeMissedRollover`, and `buildReviewNotificationCopy`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`30/30` passed), `npx expo export --platform android` (`3760` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.


## 2026-12-30 — Split Giant Lessons into Chained Multi-Part Series (AI, Prompt/JSON, & Offline)
- **What changed:**
  - **Series schema, prompts & detection (`apps/mobile/src/schemas/lesson.ts`):**
    - Added `SeriesPartCount` (`"auto" | 3 | 4 | 5`), `UserImportSeriesSchema`, `stripExistingPartPrefix()`, `formatSeriesPartTitle()` (`Part X/N · <Title>`), `extractJsonPayload()` (objects & arrays), `normalizeFlexibleSeriesJson()`, `looksLikeLessonSeriesJsonPayload()`, and `buildLessonSeriesPromptTemplate()` (composes with any of the 7 Lesson Style Blueprints).
  - **AI & offline splitters (`apps/mobile/src/services/aiLessonService.ts`, `apps/mobile/src/services/markdownParser.ts`):**
    - Added `generateLessonSeriesWithAi()` and `splitExistingLessonWithAi()` (`42s` budget for multi-part JSON).
    - Added `splitMarkdownIntoConceptSeries()` (splits long Markdown along heading sections) and `splitExistingConceptOffline()` (partitions blocks and oversized `micro_cards` blocks into balanced Feynman-sized parts).
  - **Atomic batch save & Journey link rewiring (`apps/mobile/src/db/conceptRepository.ts`):**
    - Added `saveLessonSeries()` inside a single SQLite transaction: creates/ensures target folder, assigns unique slugs and sequential `sort_order`, prefixes `Part X/N · `, saves all parts as **Unread**, auto-chains `prerequisite` `concept_links` (`Part 1 → Part 2 → ... → Part N`), and optionally rewires existing incoming/outgoing Journey links onto `Part 1` / `Part N` when replacing a giant lesson.
  - **Shared checklist preview & UI flows (`SeriesChecklistPreview.tsx`, `ImportLessonSheet.tsx`, `LessonDetailScreen.tsx`, `App.tsx`):**
    - Created reusable `SeriesChecklistPreview` with checkable parts, existing folder chips + 1-tap **`+ New: <Series Title>`** folder option, and **`Replace Original` (default) vs `Keep Original`** toggle.
    - Added **`Single Lesson` | `Split into Series`** toggle + **`Auto (2–6) / 3 / 4 / 5 Parts`** pills above the 7-Style Blueprints carousel and `SERIES JSON DETECTED` auto-detection in `ImportLessonSheet`.
    - Added **`← Previous Part` / `Next Part →`** series navigation stepper and **`Split into Smaller Lessons`** panel (AI Split, Copy Split Prompt + Paste Series JSON, Offline Split) in `LessonDetailScreen`.
  - **Tests (`apps/mobile/src/__tests__/lessonPipeline.test.mts`):** Added unit test covering `stripExistingPartPrefix`, `formatSeriesPartTitle`, `buildLessonSeriesPromptTemplate`, `looksLikeLessonSeriesJsonPayload`, `normalizeFlexibleSeriesJson` (object + array), `splitMarkdownIntoConceptSeries`, and `splitExistingConceptOffline`.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`31/31` passed), `npx expo export --platform android` (`3761` modules bundled cleanly).
- **Next steps:** Run `--update` whenever ready to publish via OTA.


## 2027-01-02 — Fix Cramped `visual_compare` Side-by-Side Layout on Mobile
- **What changed:**
  - **Auto-stacking & header fix (`apps/mobile/src/components/lessons/LessonRenderer.tsx`):**
    - Added `hasDenseComparePanel()` and `useWindowDimensions()` in `VisualCompareView` so `side_by_side` blocks automatically stack vertically full-width on phone screens (`< 520dp`) when panels contain longer titles (`> 18` chars), badges (`> 12` chars), code lines (`> 18` chars), row labels (`> 22` chars), or row details (and always on `< 360dp`).
    - Compact short-label comparisons remain side-by-side with headers stacked vertically (`gap-1.5 items-start`), and stacked panels with long `title + badge` (`> 30` chars) also stack the badge cleanly under the title so titles never get squeezed into vertical character-by-character columns.
    - Wrapped panel `code` snippets in a horizontal `ScrollView` (`showsHorizontalScrollIndicator={false}`) to prevent awkward mid-command line breaks.
    - Updated checklist rows to `items-start` with `shrink-0` on icons and `Check`/`X` markers plus `min-w-0 flex-1` on text containers so wrapped lines stay neatly aligned.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`31/31` passed), `npx expo export --platform android` (`3761` modules bundled cleanly).
- **Next steps:** Run `--update` to publish via OTA (no `.apk` rebuild needed).


## 2027-01-02 — Full Lesson Layout Audit, Stale Series Badge Fix & Non-JSON Diagnostics (`v1.1.53`)
- **What changed:**
  - **Full header/grid/code audit (`apps/mobile/src/components/lessons/LessonRenderer.tsx`):**
    - `micro_cards`, `CalloutCardView`, and `SlotLanesView`: stack badge below title when combined text exceeds ~30–32 chars; otherwise use `items-start`, `min-w-0 flex-1`, and `shrink-0` on badges.
    - `FlashcardsView`, `TerminalSimView`, and `QuizCardView`: added `flex-1 min-w-0` on headings and `shrink-0` on counter badges so long headings cannot push badges off-screen.
    - `CardGridView`: auto-reduces dense 3-column / 2-column grids on narrow phones (`< 430dp` / `< 360dp`) so titles and badges stay readable.
    - `StepTimelineView`, `micro_cards` diffs/commands, and `micro_cards` checklists: wrapped code/diff/command lines in horizontal `ScrollView` and aligned checklist icons/markers to `items-start` with `shrink-0`.
  - **Series paste & stale badge fix (`apps/mobile/src/components/lessons/ImportLessonSheet.tsx`):**
    - Fixed missing `setDetectedSeriesJson(false)` reset on empty input / `Clear`, guarded `isSeriesJson`/`isJson` on non-empty content, and cleared `stagedSeries` on reset.
    - Refreshed clipboard detection on `Input` `onFocus` and labeled the 1-tap banner **`Series JSON found in clipboard`** (`Paste Series`) vs **`Lesson JSON found in clipboard`**.
    - Triggered `triggerPasteCheck()` immediately after tapping `Paste` or the clipboard banner.
  - **Non-JSON diagnostic helper (`apps/mobile/src/schemas/lesson.ts`, `ImportLessonSheet.tsx`):**
    - Added `diagnoseNonLessonJson()` to classify pasted non-JSON text as `truncated`, `syntax`, `missing_schema`, or `plain_notes` and display both **why** detection failed and **what to do next**.
  - **Tests (`apps/mobile/src/__tests__/lessonPipeline.test.mts`):** Added unit test covering all 4 `diagnoseNonLessonJson()` cases.
  - **OTA metadata (`apps/mobile/app.json`):** Updated `v1.1.53` release notes (`expo.version` unchanged at `"1.1.0"`).
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`32/32` passed), `npx expo export --platform android` (`3761` modules bundled cleanly).
- **Next steps:** Publish `v1.1.53` via `eas-cli update --branch preview`.


## 2027-01-02 — 1-Level Subfolders, Raised Series Part Limits & Move-to-Folder Controls
- **What changed:**
  - **1-level subfolder path helper (`apps/mobile/src/services/folderPaths.ts`):** Uses `" / "` (space-slash-space) inside the existing `category` string (zero DB/API/Alembic migration, 100% OTA-compatible) so labels like `"CI/CD"` stay intact. Includes `parseFolderPath`, `formatFolderPath`, `groupFoldersForRoot`, `getSubfoldersForParent`, `buildFolderScopeOptions`, and `matchesFolderScope`.
  - **Subfolder UI & hierarchy-aware CRUD (`HomeScreen.tsx`, `SectionDetailScreen.tsx`, `conceptRepository.ts`, `App.tsx`):**
    - Root `FolderCabinet` rolls up subfolders (e.g. `AWS / EC2`, `AWS / S3`) into one parent folder card (`AWS`) with combined progress and subfolder count.
    - Opening a parent folder displays its **`SUBFOLDERS`** section (with progress bars, due badges, and **`New Subfolder`** form) above any direct lessons; opening a subfolder shows a `Parent /` breadcrumb and `Back` steps cleanly `Lesson → Subfolder → Parent → Folders`.
    - `renameSection()` and `deleteSectionAndLessons()` now support `sectionId: string | null` and cascade cleanly to child subfolders (`"Old / Child"` → `"New / Child"`).
  - **Single & batch Move to Folder (`MoveToFolderCard.tsx`, `LessonDetailScreen.tsx`, `SectionDetailScreen.tsx`, `conceptRepository.ts`):**
    - Added atomic `moveConceptsToCategory()` and reusable zero-`Modal` `MoveToFolderCard` (supports searching existing folders/subfolders and creating a new folder or `Parent / Subfolder` on the fly).
    - Added **`Move`** button to `LessonDetailScreen` header and **`Move (N)`** to `SectionDetailScreen` multi-select action bar.
  - **Parent-group filtering in Practice & Journey (`practiceEngine.ts`, `FolderQuizCard.tsx`, `PracticeScreen.tsx`, `JourneyScreen.tsx`):**
    - Added **`<Parent> (All)`** chips alongside individual subfolder chips across Folder Quiz, Cloze, and Journey Map so users can study/visualize one subfolder or the entire parent group.
  - **Raised series part limits (`schemas/lesson.ts`, `markdownParser.ts`, `ImportLessonSheet.tsx`, `LessonDetailScreen.tsx`):**
    - Increased `UserImportSeriesSchema` and `normalizeFlexibleSeriesJson` cap from `10` → **`15`** parts.
    - Updated `SeriesPartCount` to `"auto" | 3 | 4 | 5 | 6 | 7 | 8`, prompt guidance to `between 2 and 10`, UI pills to horizontal scrolling (`Auto (2–10)`, `3–8 Parts`), and offline `resolveTargetChunkCount()` up to `8` parts.
  - **Tests (`apps/mobile/src/__tests__/lessonPipeline.test.mts`):** Added unit tests for `folderPaths` (`CI/CD` safety, rollup, scope matching, option ordering) and raised series limits.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`34/34` passed), `npx expo export --platform android` (`3763` modules bundled cleanly).
- **Next steps:** Run `--update` to publish via OTA (no `.apk` rebuild needed), then start **AWS Series 1 (`AWS / EC2`, 7 parts)**.


## 2027-01-02 — Cabinet/List Folder Toggle, Subfolder Rename/Edit, Double-Tap + Quick-Open Bar, Date Dial & Feynman Scroll Fixes
- **What changed:**
  - **Shared `Cabinet` | `List` view toggle & quick-open UX (`FolderCabinet.tsx`, `HomeScreen.tsx`, `SectionDetailScreen.tsx`, `App.tsx`):**
    - Exported `FolderViewMode`, `FolderViewToggle`, and floating `FolderQuickOpenBar` from `FolderCabinet.tsx`; persisted `folder_view_mode` in SQLite `app_meta` via `App.tsx` so toggling on main Folders or inside a parent folder stays in sync.
    - Added **double-tap-to-open** (`340ms` window) on `FolderTabStrip` tabs plus a floating bottom `FolderQuickOpenBar` (`Open` + `⋮` menu) in Cabinet mode so users scrolled down through many folders don't have to scroll back up.
    - Rendered subfolders inside `SectionDetailScreen` with the same `FolderCabinet` look when `Cabinet` is active, and list cards with `⋮` menu when `List` is active.
    - Added inline subfolder action menu (`Open Subfolder`, `Rename / Edit Subfolder`, `Delete Subfolder & Lessons`), rename form (preserves `"Parent / "` prefix), delete confirmation, and combined parent-folder progress bar totals.
  - **Date Dial & All Schedules layout (`DateDialModal.tsx`):**
    - Replaced fixed `pb-28` outer clipping and oversized `dialHeight` with flex-measured `dialHeight` (`onLayout`) and safe-area-aware bottom clearance inside the `All Schedules` `ScrollView` and `Date Dial` action footer — fixing both the squished `Start Feynman Review` button and the bottom cutoff gap above `FloatingNavBar`.
  - **Feynman keyboard scroll fix (`FeynmanScreen.tsx`):**
    - Removed the 3 `scrollRef.current?.scrollToEnd({ animated: true })` `onFocus` handlers so `KeyboardScrollView` keeps the focused textbox directly above the keyboard instead of auto-scrolling into empty bottom padding.
- **Verification:** `npm run typecheck` (`0` errors), `npm test` (`34/34` passed), `npx expo export --platform android` (`3763` modules bundled cleanly).
- **Next steps:** Send `--update` to publish via OTA (no `.apk` rebuild needed).