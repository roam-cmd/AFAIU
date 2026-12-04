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
