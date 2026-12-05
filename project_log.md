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
