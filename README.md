<div align="center">
  <img src="apps/mobile/assets/icon.png" alt="AFAIU Logo" width="120" height="120" style="border-radius: 24px;" />

  <h1>AFAIU: As Far As I Understand</h1>

  <p>
    <strong>Turn messy engineering notes, study guides, and AI explanations into bite-sized visual lessons, interactive diagrams, multi-part series, Feynman practice, spaced repetition, and tracked study sessions right on your Android phone.</strong>
  </p>

  <p>
    <a href="https://github.com/roam-cmd/AFAIU/releases">
      <img src="https://img.shields.io/badge/DOWNLOAD-ANDROID%20APK-18181B?style=for-the-badge&logo=android&logoColor=white&labelColor=09090B" alt="Download Android APK" />
    </a>
    <img src="https://img.shields.io/badge/APP-v1.1.0%20%28OTA%20v1.1.52%29-18181B?style=for-the-badge&labelColor=09090B" alt="App Version" />
    <a href="#license">
      <img src="https://img.shields.io/badge/LICENSE-MIT-18181B?style=for-the-badge&labelColor=09090B" alt="MIT License" />
    </a>
  </p>
</div>

> [!WARNING]
> **Early-Stage Disclaimer:** AFAIU is under active personal development and has **not been thoroughly tested** across all Android devices, OS versions, or edge cases yet. Expect occasional bugs or breaking changes, and avoid relying on it as your sole backup for mission-critical study notes or exam material.

---

## About

**AFAIU** (*As Far As I Understand*) is a standalone, offline-first Android learning app built around active recall and the **Feynman Technique**. Everything lives locally on-device in SQLite behind a high-contrast monochrome Grid interface, with optional multi-provider BYOK AI formatting, Android notifications, OTA updates, and multi-device cloud sync.

*Built via human-directed, AI-assisted development, combining explicit architecture rules, strict runtime schema validation, automated test suites, and real-device Android testing.*

### Key Features
- **Filing-Cabinet Library & Navigation:** Organize lessons into folders with progress tracking, descriptions, instant search, **Recently Added** lessons strip, per-folder search/sorting (`Custom`, `Newest`, `Oldest`, `A-Z`, `Due Soonest`), long-press multi-select with atomic bulk delete, sticky Edit Save/Delete bar, and a unified app-wide Back history stack.
- **Visual & Interactive Lesson Blocks:** Data-driven native renderers for `micro_cards`, `flow_diagram` (React Flow-style DAGs), `step_timeline`, `architecture_card`, `terminal_sim`, `command_builder`, `comparison_table`, `visual_compare`, `card_grid`, `cell_matrix`, `slot_lanes`, `callout_card`, `flashcards`, `quiz_card`, and `predict_output`, with forward-compatible `unsupported_block` fallback.
- **On-Phone Lesson Creation & 7 Style Blueprints:** Paste notes, Markdown, ChatGPT replies, or validated JSON (with 1-tap clipboard banner detection and async checking spinner). Swipe across **7 Lesson Style Blueprints** (`Full & Thorough`, `Concise`, `Short Summary`, `All Visuals`, `Quiz & Practice`, `Code Breakdown`, `Strict Fidelity`) with animated wireframe previews and step-by-step instructions. Works 100% offline or with optional BYOK AI (**Gemini**, **ChatGPT**, **Claude**, and **OpenRouter `:free` models** with automatic fallback). Includes **Redo Explanation with AI** in-place inside any lesson.
- **Split Giant Lessons into Chained Series:** Break oversized notes or saved lessons into Feynman-sized parts (`Part 1/N · Title`) using **AI Split**, **Copy Split Prompt + Paste Series JSON**, or **Offline Split** (`Auto (2-6)`, `3`, `4`, or `5` parts). Preview with a checklist, create a dedicated folder in 1 tap, choose **Replace Original** (default, re-wiring Journey links) or **Keep Original**, auto-chain prerequisite links, and step through with **Previous Part / Next Part** buttons.
- **Feynman Mode & Smart Overdue Rollover:**
  - Opt-in spaced repetition (newly added lessons stay unread until their first review). Due lessons and reminder notification taps launch straight into **Cold Recall** (skipping warm-up, with a *View Notes Anyway* escape hatch).
  - Includes **"How do you implement this?"** recall field (with persistent per-lesson *Not applicable* toggle), accurate technical keyword extraction, **AI Gap Spotter** with follow-up Q&A history, and a visual **Feynman History Flow** chain.
  - **Offline-Resilient AI:** Fail-fast offline detection vs. shared 15-second slow-internet timeout budget, auto-saved offline drafts (*Save Draft & Exit*), in-place **Inspect with AI & Get Follow-Up** upgrade on saved offline attempts, **No AI Needed (Keep Offline Only)** dismiss option, and a **Pending AI Reviews** queue on Practice.
  - **Informative Missed Rollover & Notifications:** Overdue lessons roll into Today with exact labels (`Missed yesterday · Moved to today`, `Missed 5d ago (Dec 25) · Moved to today`) across Folders, Practice, Date Dial, Journey, Feynman, and Android notifications, queued oldest-missed-first, with pre-scheduled `+1d` / `+2d` follow-up nudges.
- **Practice Hub:** 100% offline **Folder Multiple-Choice Quiz** (`Easy`, `Medium`, `Difficult`, `Mixed`, `10/15/20/Custom 1-50`, AI / Prompt+JSON / Offline, with saved quiz sessions), **Interleaved Quick Drills** across folders, and **Cloze / Fill-in-the-Blank** recall feeding into spaced repetition.
- **Productivity Study Clock & Hours Record:** Drift-free **Stopwatch** (with same-day *Continue* merging & midnight splitting), **Countdown**, and customizable **Pomodoro** (with completion chime), live background Android status-bar notification with actions, global `MiniTimerBar`, exact `H:MM` study analytics (`Today`, `7D`, `30D`, `All-Time`, streak, bar chart, folder/lesson breakdowns), manual past-time logging, editable history, and cross-device sync.
- **Journey Mastery Map:** Virtualized React Flow DAG with smart default folder scoping (`>30` lessons, *All Folders* 1 tap away), sliding viewport-sized SVG rendering, tap-only animated wires, **Jump-to-Lesson** search, floating bottom preview dock, offline inverted-index auto-mapping, cached AI graph organization, and locked manual prerequisite links.
- **Review Date Dial & All Schedules:** Full-screen polar touch roulette calendar plus an **All Schedules** heatmap view showing daily recorded study time, overdue rollover summaries, and past-date *Moved to Today* cards with **Jump to Today**.
- **Optional Cloud Sync, Email Verification & OTA Updates:** Stateless JWT accounts with **Brevo HTTPS 6-digit OTP** email verification & forgot-password reset, Last-Write-Wins delta sync (AI API keys stay strictly on-device and are never synced), and in-app **Check for App Updates** powered by `expo-updates`.

---

## Project Layout

```text
apps/
  mobile/              # Standalone offline-first Expo / React Native Android app
    src/
      components/      # AniUI primitives (ui/), lesson renderers & series preview, SVG/Reanimated visuals
      db/              # expo-sqlite schema, migrations, caching & repositories
      schemas/         # Strict Zod contracts (lessons, series, clock, sync)
      screens/         # Home, Section, LessonDetail, EditLesson, Feynman, Practice, Journey, Clock, Settings
      services/        # AI providers, Feynman engine, clock engine, notifications, nav stack, sync client
      __tests__/       # Node unit test suite (31 tests)
    assets/seed/       # Canonical offline seed pack
  api/                 # Optional FastAPI + SQLModel + PostgreSQL cloud sync server
    app/               # N-tier routers, services, repositories, schemas, models, Brevo email client
    tests/             # Pytest suite (5 tests)
content/               # Canonical content notes & seed sources
```

---

## Tech Stack

| Layer | Stack |
| :--- | :--- |
| **Mobile App** | React Native `0.88`, Expo (SDK `58`), TypeScript `6`, Uniwind (Tailwind CSS `v4`) |
| **On-Device Storage** | `expo-sqlite` (WAL + 16 MB page cache), `expo-secure-store` (Android Keystore) |
| **Visuals & Motion** | `react-native-svg`, `react-native-reanimated` `4`, custom Jura typography |
| **Backend Sync API** | FastAPI (Python `3.14+`, `uv`), SQLModel, Pydantic `v2`, Argon2 + JWT, GZip |
| **Cloud DB, Email & Hosting** | Neon (Serverless PostgreSQL), Brevo (HTTPS Email OTP API), Render (Docker) |
| **AI Providers (Optional BYOK)** | Google Gemini, OpenAI ChatGPT, Anthropic Claude, OpenRouter (`:free` only) |

---

## Libraries Used

### Mobile (`apps/mobile`)
- **UI & Styling:** AniUI primitives (`src/components/ui/`), `uniwind`, `tailwindcss`, `class-variance-authority`, `tailwind-merge`, `lucide-react-native`, `@expo-google-fonts/jura`, `expo-font`, `expo-status-bar`
- **Animation & Vector Graphics:** `react-native-reanimated`, `react-native-svg`, `react-native-worklets`, `react-native-safe-area-context`
- **Data, Validation & Device:** `expo-sqlite`, `expo-secure-store`, `expo-clipboard`, `expo-notifications`, `expo-updates`, `zod`

### Backend API (`apps/api`)
- **Framework & Server:** `fastapi`, `uvicorn`, `pydantic-settings`, `email-validator`
- **Database & Migrations:** `sqlmodel`, `psycopg[binary]`, `alembic`
- **Auth & Rate Limiting:** `pyjwt`, `pwdlib[argon2]`, `slowapi`
- **Testing:** `pytest`, `httpx`

---

## Startup

### Prerequisites
- **Node.js** 20+ & **npm**
- **Expo Go** (or preview `.apk`) installed on your Android phone
- **Python 3.14+** & **`uv`** (optional, for running the Cloud Sync API locally)
- **Docker** & **Docker Compose** (optional, for local PostgreSQL + API testing)

### 1. Run the Mobile App (Offline-First)
```bash
cd apps/mobile
npm install
npx expo start
```
Scan the QR code with **Expo Go** on Android. The app works 100% standalone offline out of the box.

*(Optional)* To point the mobile app to a custom Cloud Sync server, copy `apps/mobile/.env.example` to `apps/mobile/.env`:
```env
EXPO_PUBLIC_API_URL=https://afaiu-api.onrender.com
```

### 2. Run the Cloud Sync Backend Locally (Optional)

**Option A: Docker Compose (FastAPI + PostgreSQL):**
```bash
docker compose up --build
```
Verify at `http://localhost:8000/health`.

**Option B: Direct with `uv`:**
```bash
cd apps/api
cp .env.example .env
uv sync
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
*(Optional email OTP env vars in `apps/api/.env`: `BREVO_API_KEY`, `EMAIL_SENDER_ADDRESS`, `EMAIL_SENDER_NAME`. Skipped cleanly in local dev/test when unset.)*

### 3. Run Tests & Checks
```bash
# Mobile unit tests, TypeScript check & Android bundle check
cd apps/mobile
npm test
npm run typecheck
npx expo export --platform android

# Backend pytest suite
cd apps/api
uv run pytest -v
```

### 4. Build Android `.apk` & Publish OTA Updates
```bash
# Full standalone Android APK (only needed when native plugins/config change)
cd apps/mobile
npx eas build --platform android --profile preview

# Instant JS/UI OTA update (matches installed APK runtimeVersion)
cd apps/mobile
npx eas-cli update --branch preview --message "v1.1.52: <short summary>"
```

---

## License

This project is licensed under the **MIT License**. See [apps/mobile/LICENSE](apps/mobile/LICENSE) for details.
