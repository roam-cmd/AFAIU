---
trigger: model_decision
name: Backend, Database & Sync API Rules (Phase 2)
description: Apply when creating or editing apps/api FastAPI routes/services/repositories, PostgreSQL/SQLModel schemas, Alembic migrations, cloud sync endpoints, JWT auth, Docker/Nginx config, or pytest suites.
---

# Backend & Cloud Sync Standards (`apps/api/` — Phase 2)

## 1. Role in Architecture
- `apps/api/` is the **Phase 2 cloud sync and user-account service** for the local-first Android `.apk` in `apps/mobile/`. It is not required for MVP offline functionality.

## 2. FastAPI & Database Architecture
- **N-Tier Modularity:** Follow the N-tier layout inside `apps/api/app/` (`routers -> services -> repositories -> models/schemas`, using `uv`, Pydantic v2, SQLModel, Alembic). Keep routers thin; isolate sync logic, `logs.md` parsing, and DB queries in dedicated service/repository modules.
- **Database Hygiene & Sync Compatibility:** Use explicit Alembic migrations for schema changes. Store structured lesson and visualization payloads in typed JSONB columns that match `apps/mobile/schemas/` Zod definitions 1:1. Support delta sync using `id` (UUID), `updated_at`, `deleted_at`, and `is_custom_override`.

## 3. Mobile-First Auth & Networking
- **Stateless Token Authentication:** Implement JWT authentication using `Authorization: Bearer <token>` headers rather than browser cookie sessions. Return `access_token` and `refresh_token` in the JSON response payload.
- **API-Only Reverse Proxy:** Treat the backend strictly as a headless API service. Because the React Native UI is compiled into the native `.apk` bundle and native HTTP clients do not enforce browser CORS, configure Nginx solely for TLS termination and reverse-proxying API traffic to FastAPI—omit static asset hosting and unnecessary browser CORS configurations.
- **Host Binding:** Bind the local development server to all network interfaces (`uvicorn app.main:app --host 0.0.0.0 --reload`) so Android emulators and physical devices can reach it outside the host loopback.

## 4. Backend Verification
- From `apps/api/`, run `uv run pytest`, run linter/typecheck, and verify FastAPI starts cleanly before finishing.
