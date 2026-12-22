# Database and API

> Long version (every model, keys, queries, env vars, backups, and the planned Neon PostgreSQL migration): [`docs/Database/DATABASE.md`](../Database/DATABASE.md).

## Database

Prisma 5, SQLite, `prisma/schema.prisma`. No migrations folder — schema is applied with `prisma db push` (also inside `npm run build`). JSON is stored as **strings** (SQLite): parse with helpers, never assume objects.

### Models

| Model | Key fields | Notes |
|---|---|---|
| `User` | id(uuid), email (unique), phone? (unique, canonical `+<country><number>`), name, passwordHash?, image, theme, `featureToggles` JSON, `pulseCheck` JSON, `role` (`USER`/`EDITOR`/`MANAGER`; `ADMIN` only for `admin`), `status` (`ACTIVE`/`PENDING`/`REJECTED`), `mustChangePassword`, `permissions` JSON, `prefs` JSON, lastActiveAt | Parse with `parsePermissions`, `parsePrefs` |
| `Trail` | slug (unique), title, category, description, difficulty, estimatedHours, icon, coverImage | Prisma trails (8 seeded) — not manuals |
| `Chapter` | trailId, title, order, content, estimatedMinutes | `@@unique([trailId, order])` |
| `Progress` | userId, chapterId, completedAt | `@@unique([userId, chapterId])` |
| `Note` | userId, title, body, tags (string, default `general`), trailId? | |
| `ChapterFeedback` | userId, chapterId, rating, comment | unique per user+chapter |
| `ChapterMarginNote` | userId, chapterId, text | |
| `ShowcaseItem` | userId, title, description, linkUrl, trailId?, category, visibility (`private`/`public`), thumbnail, links JSON, sortOrder | |
| `TrailCertificate` | userId, trailId, certificateCode (unique) | unique per user+trail |
| `Streak` | userId (unique), currentCount, longestCount, lastCheckIn | |
| `Badge` | userId, name, title, description, icon | |
| `Book`, `ReadingProgress`, `Bookmark`, `Highlight` | — | **Unused** (no API/UI) |
| `ManualHighlight` | id (client-supplied), userId, chapterId, tabType, text, color, start, reviewLater, reviewAt | `@@index([userId, chapterId])`; manual chapter ids are strings from TS files, no FK |
| `LifeLabAttempt` | id(cuid), userId, arenaId, prompt, answer, scores JSON, xp | |
| `SiteConfig` | id=`site`, features JSON | single row of global flags |
| `Manual` | id `manual-<slug>`, slug (unique), source `BUILTIN`/`USER`, visibility `SHARED`/`PRIVATE`, ownerId → User (null for BUILTIN), createdById, data (JSON: whole manual incl. chapters, or official edits for a built-in), version | **Source of truth for saved manuals.** SHARED = official, read by everyone, changed by the admin only. PRIVATE = owner (+ admin). Chapters live in `data`, so they follow the manual. `version` blocks stale saves (409). Rules: `src/lib/manualAccess.ts`; DB code: `src/lib/manualStore.ts` |
| `ManualContent` | (userId, key) primary key, value (JSON string), updatedAt | Per-user manual **preferences** (hidden manuals, category list). Older rows with `hearth_user_manuals_v1` / `hearth_manual_custom_data_<id>` are kept read-only for the migration (plus a `hearth_manuals_migrated_v2` marker per user) |
| `PasswordResetToken` | email, token (unique), kind (`code`/`session`), attempts, expiresAt | |

### Relationships

```
User 1─* Progress *─1 Chapter *─1 Trail
User 1─* Note *─0..1 Trail          (SetNull)
User 1─* ShowcaseItem *─0..1 Trail  (SetNull)
User 1─* TrailCertificate *─1 Trail
User 1─1 Streak ; User 1─* Badge
User 1─* ChapterFeedback / ChapterMarginNote *─1 Chapter
User 1─* ManualHighlight ; User 1─* LifeLabAttempt
```
All child relations `onDelete: Cascade` unless noted.

### Seed (`prisma/seed.ts`)
**Destructive:** deletes all users, trails, progress, notes, etc., then creates the protected admin account (email `admin`), demo user `demo@hearth.study`, and 8 trails (`nextjs-server-components`, `playwright-e2e-automation`, `system-design-fundamentals`, `figma-design-tokens`, `python-async-mastery`, `ai-llm-application-architecture`, `docker-container-security`, `rest-graphql-schema-design`). Refuses production, non-local databases and runs without `SEED_CONFIRM=yes` (`prisma/seedGuard.ts`). The admin password follows `SEED_ADMIN_PASSWORD`; the demo account can sign in only with `SEED_DEMO_PASSWORD` set.

### Changing the schema
1. Edit `schema.prisma` (strings for JSON; defaults for new columns so `db push` works on existing DBs).
2. `npx prisma db push` then `npx prisma generate`.
3. Update seed if needed, any parse helper in `src/lib`, affected routes, and this file.

## API reference

**Interactive docs:** sign in as `admin` and open **`/api-docs`** (Swagger UI). The raw OpenAPI 3.1 JSON is at `/api/openapi`; its source is `src/lib/openapi.ts` — update it whenever a route changes.

Auth column: **session** = signed-in `ACTIVE` user via `requireSessionUser()`/`resolveActorUserId()` (no demo fallback; data always scoped to that user), **admin** = `requireAdmin()`, **perm:X** = `requirePermission(X)`, **public** = no check in handler (proxy still requires a JWT except `/api/auth/*`).

| Route | Methods | Auth | Models / deps | Used by |
|---|---|---|---|---|
| `auth/[...nextauth]` | GET/POST | next-auth | User | `/login` |
| `auth/register` | POST | public | User | signup |
| `auth/forgot` | POST | public | PasswordResetToken, User, Resend | forgot-password |
| `auth/verify-code` | POST | public | PasswordResetToken | forgot-password |
| `auth/reset` | POST | public (session token) | PasswordResetToken, User | forgot/reset |
| `auth/change-password` | POST | session | User | `/profile` |
| `user/profile` | GET, PATCH | session | User, Streak, Badge, Progress | `/profile` |
| `user/dashboard` | GET | session | User, Trail | `/dashboard` |
| `trails` | GET | session | Trail, Progress | pickers, home |
| `trails/[slug]` | GET | session | Trail, Progress | trail JSON |
| `progress/toggle` | POST | session | Progress, Streak, Badge | dashboard |
| `certificates/generate` | POST (`{trailId}`) | session; trail must be 100 % complete | TrailCertificate, Progress | `/certificates/[id]` |
| `notes` | GET, POST, DELETE | session; POST needs room `notes` | Note, Badge | `/notes`, `/tags` |
| `chapters/feedback` | POST | session | ChapterFeedback | reader |
| `chapters/margin-notes` | GET, POST | session | ChapterMarginNote | reader |
| `highlights` | GET (`?due=1`), POST, DELETE | session | ManualHighlight | reader, notes |
| `showcase` | GET, POST, PATCH, DELETE | session | ShowcaseItem | `/showcase-wall` |
| `me/prefs` | GET, POST | session | User.prefs, SiteConfig | settings, reader |
| `settings` | GET, POST | session | User, Note, Progress, … | **not called by UI** |
| `quote/daily` | GET | public | static | dashboard |
| `ai/coach` | POST | session + canUseAI + room aiCoach | OpenAI | `/ai` |
| `ai/cv` | POST | session + canUseAI + room aiCoach | OpenAI | `/ai` |
| `ai/quiz` | POST | session (AI only with canUseAI + aiCoach, else offline quiz) | OpenAI (fallback) | reader |
| `life-lab` | GET, POST | session; POST + canUseAI + room lifeLab | LifeLabAttempt, OpenAI | `/life-simulator` |
| `manuals/generate` | POST | perm:canUseAI | OpenAI | manuals catalog |
| `manuals/chapter` | POST | admin | writes TS file to disk | chapter editor (`chapterDisk.ts`) |
| `manuals` | GET, POST | session; POST SHARED = admin, PRIVATE = canCreate | Manual | manual store (`features/local-storage.ts`) |
| `manuals/[slug]` | GET, PUT (`baseVersion`), DELETE | session + `manualAccess.ts` (official: admin; private: owner/admin; others get 404) | Manual | manual store, reader |
| `admin/manuals/migrate` | GET (dry run), POST | admin | ManualContent → Manual | migration check |
| `manuals/content` | GET, PUT, DELETE | session; PUT/DELETE need any content permission; only preference keys are writable (old keys → 410) | ManualContent | preferences (`features/local-storage.ts`) |
| `admin/users` | GET, PATCH (`status`, `role`, `permissions`) | admin | User | `/admin` |
| `openapi` | GET | admin | static spec (`src/lib/openapi.ts`) | `/api-docs` |
| `admin/features` | GET, POST | admin | SiteConfig | `/admin`, `/settings` |

**⚠️ Unverified:** exact request/response bodies per route — read the handler before changing callers. Every `route.ts` starts with an `API:` comment summarising it.

### Conventions for routes
- Return `NextResponse.json(...)` with explicit status (400 validation, 401 unauthenticated, 403 forbidden, 503 AI unavailable).
- Every user-data endpoint uses `requireSessionUser()` and filters/writes with `userId` from the session — never from the request body. When the client supplies a record id (e.g. highlights), check ownership before updating.
- Unauthenticated `/api/*` calls are answered by `src/proxy.ts` with JSON 401/403 before reaching the handler.
- AI: call `openAIChat()` in `src/lib/openai.ts`; handle `usedAI:false`.

## Integrations
| Service | File | Env |
|---|---|---|
| OpenAI (`gpt-4o-mini`) | `src/lib/openai.ts` | `OPENAI_API_KEY` |
| Resend email | `src/lib/mail.ts` | `RESEND_API_KEY`, `EMAIL_FROM`, `NEXTAUTH_URL` for links, optional `ADMIN_NOTIFY_EMAIL` |
| Google OAuth | `src/lib/auth.ts` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |

## localStorage keys (client state)
**Manuals:** `hearth_manuals_db_v2` = browser cache of the `Manual` rows you can see (the database wins). **Preferences synced to the account** (`ManualContent`): `hearth_hidden_manual_slugs`, `hearth_manual_categories`. **Old, uploaded once then removed:** `hearth_user_manuals_v1`, `hearth_manual_custom_data_<id>`. **Browser only:** `hearth_user_manuals_updated` (event), `hearth_manual_*` (progress, level filter), `hearth_pins_updated`, `hearth_pinned_items_v2`, `hearth_theme`, `hearth_accent`, `hearth_fontSize`, `hearth_features`, `hearth_library_saved`, `hearth_user_zodiac`. Source: `src/app/manuals/features/local-storage.ts`, `src/lib/userCatalog.ts`, `src/context/ThemeContext.tsx`, `src/lib/readerMemory.ts`. Most keys are per-user: stored as `<key>::<userId>` through `src/lib/userScope.ts`. **Never rename keys or manual/chapter ids** — user data depends on them.
