<div align="center">
  <img src="apps/mobile/assets/icon.png" alt="AFAIU Logo" width="120" height="120" style="border-radius: 24px;" />

  <h1>AFAIU: As Far As I Understand</h1>

  <p>
    <strong>Turn messy engineering notes, study guides, and AI explanations into bite-sized visual lessons, interactive diagrams, Feynman practice, and spaced repetition — right on your Android phone.</strong>
  </p>

  <p>
    <a href="https://github.com/roam-cmd/AFAIU/releases">
      <img src="https://img.shields.io/badge/DOWNLOAD-ANDROID%20APK-18181B?style=for-the-badge&logo=android&logoColor=white&labelColor=09090B" alt="Download Android APK" />
    </a>
    <a href="#license">
      <img src="https://img.shields.io/badge/LICENSE-MIT-18181B?style=for-the-badge&labelColor=09090B" alt="MIT License" />
    </a>
  </p>
</div>

> [!WARNING]
> **Early-Stage Disclaimer:** AFAIU is under active personal development and has **not been thoroughly tested** across all Android devices, OS versions, or edge cases yet. Expect occasional bugs or breaking changes—avoid relying on it as your sole backup for mission-critical study notes or exam material.

---

## About

**AFAIU** (*As Far As I Understand*) is a standalone, offline-first Android learning app built around active recall and the **Feynman Technique**. Everything lives locally on-device in SQLite behind a monochrome Grid interface, with optional multi-provider AI formatting and multi-device cloud sync.

### Key Features
- **Filing-Cabinet Library:** Organize lessons into folders with progress tracking, descriptions, instant search, and zero-modal inline controls.
- **Visual & Interactive Lessons:** Data-driven native renderers for micro-cards, React Flow–style node diagrams, step timelines, architecture layers, terminal simulations, command builders, comparison tables, swipeable flashcards, and quizzes.
- **Feynman Mode:** Adaptive warm-ups (interactive React Flow building blocks, command assembly, or recall check), no-peeking plain-English explanation, offline keyword gap check, optional AI Gap Spotter with follow-up Q&A, and SM-2 spaced repetition scheduling.
- **Practice Hub:** 100% offline **Interleaved Quick Drills** (mixed across folders) and **Cloze / Fill-in-the-Blank** recall (filterable by folder and card count) that feed directly into spaced repetition.
- **Journey Mastery Map:** Interactive React Flow DAG showing concept connections, glowing mastered nodes, and lit animated edges — auto-mapped offline or organized with AI and cached locally.
- **Review Date Dial:** Full-screen polar touch roulette calendar showing due reviews and daily completions.
- **On-Phone Lesson Creation:** Paste raw notes, Markdown, ChatGPT replies, or validated JSON directly on your phone — works 100% offline or with optional on-device BYOK AI (**Gemini**, **ChatGPT**, **Claude**, and **OpenRouter `:free` models** with automatic fallback).
- **Optional Cloud Sync:** Stateless JWT accounts with Last-Write-Wins delta sync across devices (AI API keys stay strictly on-device and are never synced).

---

## Tech Stack

| Layer | Stack |
| :--- | :--- |
| **Mobile App** | React Native, Expo (SDK 58), TypeScript, Uniwind (Tailwind CSS v4) |
| **On-Device Storage** | `expo-sqlite` (local-first DB), `expo-secure-store` (Android Keystore) |
| **Visuals & Motion** | `react-native-svg`, `react-native-reanimated`, custom Jura typography |
| **Backend Sync API** | FastAPI (Python 3.14, `uv`), SQLModel, Pydantic v2, Argon2 + JWT |
| **Cloud Database & Hosting** | Neon (Serverless PostgreSQL — Free Tier), Render (Docker — Free Tier) |
| **AI Providers (Optional BYOK)** | Google Gemini, OpenAI ChatGPT, Anthropic Claude, OpenRouter (`:free` only) |

---

## Libraries Used

### Mobile (`apps/mobile`)
- **UI & Styling:** AniUI primitives (`src/components/ui/`), `uniwind`, `tailwindcss`, `class-variance-authority`, `tailwind-merge`, `lucide-react-native`, `@expo-google-fonts/jura`, `expo-font`
- **Animation & Vector Graphics:** `react-native-reanimated`, `react-native-svg`, `react-native-worklets`, `react-native-safe-area-context`
- **Data, Validation & Device:** `expo-sqlite`, `expo-secure-store`, `expo-clipboard`, `expo-updates`, `zod`

### Backend API (`apps/api`)
- **Framework & Server:** `fastapi`, `uvicorn`, `pydantic-settings`, `email-validator`
- **Database & Migrations:** `sqlmodel`, `psycopg[binary]`, `alembic`
- **Auth & Rate Limiting:** `pyjwt`, `pwdlib[argon2]`, `slowapi`
- **Testing:** `pytest`, `httpx`

---

## Startup

### Prerequisites
- **Node.js** 20+ & **npm**
- **Expo Go** installed on your Android phone (for live dev)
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

**Option A — Docker Compose (FastAPI + PostgreSQL):**
```bash
docker compose up --build
```
Verify at `http://localhost:8000/health`.

**Option B — Direct with `uv`:**
```bash
cd apps/api
cp .env.example .env
uv sync
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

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

### 4. Build Standalone Android `.apk`
```bash
cd apps/mobile
npx eas build --platform android --profile preview
```

---

## License

This project is licensed under the **MIT License** — see [apps/mobile/LICENSE](apps/mobile/LICENSE) for details.
