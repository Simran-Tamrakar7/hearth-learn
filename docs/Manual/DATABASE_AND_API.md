# Database and API

## Database

Prisma 5, SQLite, `prisma/schema.prisma`. No migrations folder — schema is applied with `prisma db push` (also inside `npm run build`). JSON is stored as **strings** (SQLite): parse with helpers, never assume objects.

### Models

| Model | Key fields | Notes |
|---|---|---|
| `User` | id(uuid), email (unique), name, passwordHash?, image, theme, `featureToggles` JSON, `pulseCheck` JSON, `role` (`USER`/`ADMIN`), `status` (`ACTIVE`/`PENDING`/`REJECTED`), `mustChangePassword`, `permissions` JSON, `prefs` JSON, lastActiveAt | Parse with `parsePermissions`, `parsePrefs` |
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
**Destructive:** deletes all users, trails, progress, notes, etc., then creates the protected admin account (email `admin`), demo user `demo@hearth.study`, and 8 trails (`nextjs-server-components`, `playwright-e2e-automation`, `system-design-fundamentals`, `figma-design-tokens`, `python-async-mastery`, `ai-llm-application-architecture`, `docker-container-security`, `rest-graphql-schema-design`). Passwords are in the seed file — do not copy them into docs or chat.

### Changing the schema
1. Edit `schema.prisma` (strings for JSON; defaults for new columns so `db push` works on existing DBs).
2. `npx prisma db push` then `npx prisma generate`.
3. Update seed if needed, any parse helper in `src/lib`, affected routes, and this file.

## API reference

Auth column: **demo** = `resolveActorUserId()` (session or demo-user fallback), **session** = `requireSessionUser()`/`getServerSession`, **admin** = `requireAdmin()`, **perm:X** = `requirePermission(X)`, **public** = no check in handler (proxy still requires a JWT except `/api/auth/*`).

| Route | Methods | Auth | Models / deps | Used by |
|---|---|---|---|---|
| `auth/[...nextauth]` | GET/POST | next-auth | User | `/login` |
| `auth/register` | POST | public | User | signup |
| `auth/forgot` | POST | public | PasswordResetToken, User, Resend | forgot-password |
| `auth/verify-code` | POST | public | PasswordResetToken | forgot-password |
| `auth/reset` | POST | public (session token) | PasswordResetToken, User | forgot/reset |
| `auth/change-password` | POST | session | User | `/profile` |
| `user/profile` | GET, PATCH | session | User, Streak, Badge, Progress | `/profile` |
| `user/dashboard` | GET | demo | User, Trail | `/dashboard` |
| `trails` | GET | demo | Trail, Progress | pickers, home |
| `trails/[slug]` | GET | demo | Trail, Progress | trail JSON |
| `progress/toggle` | POST | demo | Progress, Streak, Badge | dashboard |
| `certificates/generate` | POST (`{trailId}`) | demo | TrailCertificate | `/certificates/[id]` |
| `notes` | GET, POST, DELETE | demo | Note, Badge | `/notes`, `/tags` |
| `chapters/feedback` | POST | demo | ChapterFeedback | reader |
| `chapters/margin-notes` | GET, POST | demo | ChapterMarginNote | reader |
| `highlights` | GET (`?due=1`), POST, DELETE | session | ManualHighlight | reader, notes |
| `showcase` | GET, POST, PATCH, DELETE | session | ShowcaseItem | `/showcase-wall` |
| `me/prefs` | GET, POST | session | User.prefs, SiteConfig | settings, reader |
| `settings` | GET, POST | demo | User, Note, Progress, … | **not called by UI** |
| `quote/daily` | GET | public | static | dashboard |
| `ai/coach` | POST | session | OpenAI | `/ai` |
| `ai/cv` | POST | session | OpenAI | `/ai` |
| `ai/quiz` | POST | session | OpenAI (fallback) | reader |
| `life-lab` | GET, POST | session | LifeLabAttempt, OpenAI | `/life-simulator` |
| `manuals/generate` | POST | perm:canUseAI | OpenAI | manuals catalog |
| `manuals/chapter` | POST | **none** | writes TS file to disk | chapter editor (`chapterDisk.ts`) |
| `admin/users` | GET, PATCH | admin | User | `/admin` |
| `admin/features` | GET, POST | admin | SiteConfig | `/admin`, `/settings` |

**⚠️ Unverified:** exact request/response bodies per route — read the handler before changing callers. Every `route.ts` starts with an `API:` comment summarising it.

### Conventions for routes
- Return `NextResponse.json(...)` with explicit status (400 validation, 401 unauthenticated, 403 forbidden, 503 AI unavailable).
- Mutating endpoints should use `requireSessionUser()` or `resolveActorUserId({ allowDemo: false })`, not the demo fallback.
- AI: call `openAIChat()` in `src/lib/openai.ts`; handle `usedAI:false`.

## Integrations
| Service | File | Env |
|---|---|---|
| OpenAI (`gpt-4o-mini`) | `src/lib/openai.ts` | `OPENAI_API_KEY` |
| Resend email | `src/lib/mail.ts` | `RESEND_API_KEY`, `EMAIL_FROM`, `NEXTAUTH_URL` for links |
| Google OAuth | `src/lib/auth.ts` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |

## localStorage keys (client state)
`hearth_user_manuals_v1`, `hearth_user_manuals_updated`, `hearth_manual_*` (progress), `hearth_manual_custom_data_<id>`, `hearth_hidden_manual_slugs`, `hearth_pins_updated`, `hearth_pinned_items_v2`, `hearth_theme`, `hearth_accent`, `hearth_fontSize`, `hearth_features`, `hearth_library_saved`, `hearth_user_zodiac`. Source: `src/app/manuals/features/local-storage.ts`, `src/lib/userCatalog.ts`, `src/context/ThemeContext.tsx`, `src/lib/readerMemory.ts`. Most keys are per-user: stored as `<key>::<userId>` through `src/lib/userScope.ts`. **Never rename keys or manual/chapter ids** — user data depends on them.
