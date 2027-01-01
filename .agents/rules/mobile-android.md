---
trigger: model_decision
name: React Native, Visuals & Android APK Standards
description: Apply when creating or editing apps/mobile screens, AniUI components, interactive lesson blocks, SVG/Reanimated visuals, expo-sqlite repositories, Zod schemas, expo-secure-store, or Android build configs (app.json, eas.json, Gradle).
---

# Mobile UI / UX, Storage & Visualization Standards (`apps/mobile/`)

## 1. Folder Architecture (`apps/mobile/`)
- Keep root strictly for entrypoints & config (`App.tsx`, `index.ts`, `app.json`, `eas.json`, `global.css`, `package.json`, `assets/seed/`). Place all application source under `src/` (with `@/*` mapped to `./src/*`):
  - `src/screens/` — App screens & views
  - `src/components/ui/` — AniUI copy-paste primitives (`npx @aniui/cli`)
  - `src/components/lessons/` — Data-driven interactive templates (`MicroCards`, `TerminalSim`, `CommandBuilder`, `PredictOutput`)
  - `src/components/visuals/` — Native SVG/Reanimated visuals (`BackgroundPaths`, `FlowDiagram`)
  - `src/db/` — `expo-sqlite` schema, migrations, and repository modules
  - `src/schemas/` — Strict Zod schemas for lesson JSON blocks, seed packs, and user imports
  - `src/services/` — Seed importer, Markdown parser, and Phase 2 sync client
  - `src/theme/`, `src/types/`, `src/lib/`, `src/__tests__/` — Theme helpers, shared types, utilities, and tests

## 2. Local-First Storage & Optional Cloud Sync
- **On-Device Persistence:** Store concepts, lesson JSON payloads, user progress, and `--redo` revisions in `expo-sqlite` via typed repository functions. Include `id` (UUID), `updated_at`, `deleted_at`, and `is_custom_override` on every synced table.
- **Strict Import Validation:** Validate both bundled seed packs and user-pasted JSON lessons through Zod before writing to SQLite; surface clear, actionable error messages on invalid JSON.
- **Secure Secrets & Phase 2 Networking:** Use `expo-secure-store` (Android Keystore) for optional BYOK API keys or Phase 2 JWT `access_token` / `refresh_token` (`Authorization: Bearer <token>`). Configure any Phase 2 API base URL via environment variables—never `localhost` (use `http://10.0.2.2:8000` for Android Emulator, LAN IP for physical dev devices). Allow cleartext HTTP *only* in dev/preview builds, never production APKs.

## 3. Design System, Theme & Visualizations
- **Component Library (AniUI):** Use **AniUI** (`https://www.aniui.dev/docs`) via `npx @aniui/cli` (Uniwind / NativeWind + `rn-primitives`) for all standard UI primitives (`Button`, `Card`, `Badge`, `Input`, `Sheet`, `Tabs`, etc.) in `components/ui/`.
- **Signature Theme ("Background Paths"):** Model the overall atmosphere after **Kokonut UI's "Background Paths"** (`kokonutui.com`)—calm, minimal, low-opacity flowing Bezier ribbon paths rendered natively with `react-native-svg` + `react-native-reanimated` behind hero/header surfaces. Keep animations subtle and 60fps.
- **Monochrome Black & White Palette:** Stick strictly to a high-contrast monochrome palette:
  - **Surfaces:** Pure/obsidian black (`#000000`, `#09090B`), elevated dark charcoal cards (`#111113`, `#18181B`)
  - **Ink & Accents:** Crisp pure white (`#FFFFFF`) for primary text, active states, and primary actions; neutral zinc grays (`#A1A1AA`, `#71717A`) for secondary copy; hairline borders (`#27272A`)
  - **Typography:** Clean sans-serif for headings/body + crisp monospace font for CLI commands, flags, and terminal output. No neon colors or purple gradients.
- **Thumb-Friendly & Android-Ready:** Design for one-handed use with min 44x44dp touch targets, clear visual hierarchy, and zero horizontal overflow. Prefer `react-native-svg` and `react-native-reanimated` over WebViews. Handle loading, empty, invalid-import, and error states cleanly; disable in-flight buttons to prevent double-submissions. Avoid web-only APIs (`window`, `document`, DOM chart libs), and respect safe areas, status bar insets, and Android hardware back-button navigation.

## 4. Frontend & APK Verification
- Run `tsc --noEmit`, linter, and Expo Android bundle check (`npx expo export --platform android`) before finishing.
- Confirm Android build config (`app.json` / `eas.json` / Gradle) remains valid whenever native dependencies are added.
