---
trigger: always_on
name: Core Build & Concept Rules (Concept Visualizer APK)
description: Always-on project mission, monorepo layout, local-first architecture, content philosophy, execution style, contract integrity, secrets hygiene, and --redo command.
---

# Core Project Rules

## 1. Project Context & Architecture
- **What we are building:** A standalone, offline-first Android `.apk` that transforms `content/logs.md` (Linux, DevOps, CLI commands, and backend engineering notes) into **bite-sized explanations, visual diagrams, and interactive lessons**.
- **Monorepo Layout (Industry Standard):**
  - `apps/mobile/` — Primary MVP app: React Native (TypeScript, Expo / Android APK), `expo-sqlite` (on-device DB), Zod (runtime validation), AniUI (`components/ui/`), `react-native-svg` + `react-native-reanimated`.
  - `apps/api/` — Phase 2 (optional): FastAPI (Python, `uv`, Pydantic v2, N-tier layout) + PostgreSQL (SQLModel, Alembic, Docker Compose) for user accounts and multi-device cloud sync.
  - `content/` — Canonical `logs.md` and generated/validated JSON seed packs.
- **Local-First & Sync-Ready:** The `.apk` must work 100% standalone offline against `expo-sqlite` behind a clean repository layer. Every persisted record must include `id` (UUID), `updated_at`, `deleted_at` (soft delete), and `is_custom_override` so Phase 2 cloud sync drops in without rewriting UI screens.

## 2. Content & Lesson Philosophy
- **Short lines only:** Explanations must be scannable on a phone screen. Prefer 1–2 sentence micro-cards, bulleted breakdowns, and `command -> effect` pairs over walls of text.
- **Show, don't just tell:** Pair every concept with a visual (state diagram, flow, terminal preview, architecture map) or an interactive micro-lesson (tap-to-step simulation, command builder, predict-the-output, or quick recall check).
- **Data-driven templates:** Ship fixed, reusable native lesson renderers (`micro_cards`, `flow_diagram`, `terminal_sim`, `command_builder`, `predict_output`) driven by strict typed JSON payloads so new lessons require zero app rebuilds.
- **Phone-side lesson creation (no desktop IDE needed):** Support adding new lessons directly on the phone via: (1) built-in *"Copy Lesson Prompt" → Paste JSON Import* (Zod-validated), (2) quick offline Markdown `command -> effect` paste, and (3) optional BYOK API generation post-MVP.
- **Source of truth & idempotency:** `content/logs.md` is the canonical seed input. Never invent concepts that contradict `logs.md`. Re-importing `logs.md` must upsert idempotently by `source_hash`/slug without duplicating records or overwriting concepts marked `is_custom_override = true`.
- **Up-to-date facts & Console/UI navigation (ALWAYS):** Whenever authoring or updating lessons, tutorials, CLI flags, SDK snippets, pricing/defaults, or Console/UI navigation instructions (e.g. AWS, Docker, GitHub, cloud dashboards, frameworks), **verify against the latest official documentation via live web search first**. Never rely on stale memory for UI button names, wizard flows, OS defaults, or deprecated flags so step-by-step instructions match what users actually see today.

## 3. Execution & Scope Discipline
- **Build-first:** Write and edit code directly across mobile, content scripts, migrations, and tests. Keep responses concise—briefly explain trade-offs without lectures.
- **Clarify before guessing:** Ask 1–3 short questions only if requirements, lesson mechanics, or UX intent are genuinely ambiguous.
- **MVP first:** Ship the smallest standalone vertical slice end-to-end (`content/logs.md` → typed JSON seed → `expo-sqlite` → render short cards + 1 interactive visual template in `apps/mobile/`) before adding extras or Phase 2 cloud sync. Inspect existing files and outline a brief plan before multi-file edits. Never break working flows.

## 4. Contract Integrity, Verification & Security
- **1:1 Contracts:** Keep Zod schemas, TypeScript interfaces, and (when Phase 2 API is active) FastAPI Pydantic v2 schemas strictly 1:1. Never use `any` or silent fallbacks that hide broken data. Remove dead code, unused imports, and leftover `print()` / `console.log()`.
- **Verify & Log (CRITICAL):** Run all relevant typechecks, linters, tests, and build checks and fix every error before reporting done. After every completed feature or milestone, append a brief entry to `project_log.md` (what changed, affected files, verification results, next steps).
- **Secrets Hygiene:** Never read `.env` files (reference `.env.example`), never hardcode/print/echo secrets (`cat .env`, `env`, `printenv`), and use environment variables for API URLs, database credentials, and build config.

## 5. Concept Revision Command (`--redo`)
- **Trigger:** When the user types `--redo <concept name>`, that concept did not click with the current explanation, visuals, or interactive lesson.
- **Target what's lacking:** If the user specifies `explanation`, `visuals`, or `interactive lesson`, redesign those parts while preserving what works. If unspecified, rethink the entire concept presentation from a fresh angle.
- **Anchor on the user's mental model:** If the user provides their own explanation or analogy, distill it into short mobile-friendly lines and build the visual and interactive lesson directly around it.
- **Make real structural changes:** Don't just lightly reword the same layout—use a different visual metaphor, clearer breakdown, or better interaction pattern. Persist the revision with `is_custom_override = true` so future `logs.md` re-imports preserve it, then verify and log the revision.
