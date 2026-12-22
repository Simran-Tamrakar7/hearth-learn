# Hearth Learn — Database Guide

This guide covers the database **as it is today** (SQLite through Prisma) and the **planned, not yet started** move to Neon PostgreSQL. Each section says which of the two it describes.

- Source of truth for the schema: [`prisma/schema.prisma`](../../prisma/schema.prisma)
- Short table/API overview for day-to-day coding: [`docs/Manual/DATABASE_AND_API.md`](../Manual/DATABASE_AND_API.md). This file is the long version, and the database plan lives here.
- Facts were checked against `main` at `4fdee76` (PR #76 merged and deployed to production, 2026-12-17). Neon is **not** configured anywhere in the code: there is no `DIRECT_URL`, no `postgresql` provider and no `prisma/migrations/`.

> **Words used here.** *Model* = a table described in `schema.prisma`. *Row* = one record. *Primary key (PK)* = the column that identifies a row. *Foreign key (FK)* = a column that points to a row in another table. *Cascade* = deleting the parent row also deletes the child rows.

---

## 1. Database overview (current)

| Item | Value | Where |
|---|---|---|
| Provider | **SQLite** (a single file) | `datasource db { provider = "sqlite" }` in `prisma/schema.prisma` |
| SQLite version | Not pinned. Prisma's query engine bundles its own SQLite library; there is no `sqlite3` CLI in the project | — |
| ORM | **Prisma 5.22.0** (`prisma` and `@prisma/client`, verified with `npx prisma --version`) | `package.json` |
| Client | One shared `PrismaClient`, reused across hot reloads in development | `src/lib/prisma.ts` |
| Connection string | `DATABASE_URL` env var | resolved by `src/lib/databaseUrl.ts` |
| Schema changes | `prisma db push` (no migration files) | `npm run build`, `docs/Manual/SETUP_AND_DEPLOYMENT.md` |

### How the app connects
1. Server code imports `prisma` from `src/lib/prisma.ts`. Pages in the browser never talk to the database; they call `/api/*` routes.
2. `prepareDatabaseUrl()` in `src/lib/databaseUrl.ts` picks the URL:
   - `DATABASE_URL` if it is set.
   - Otherwise on Vercel (`VERCEL` env var present): `file:/tmp/hearth.db`. On a cold start it copies the `prisma/dev.db` that was bundled at build time (`next.config.ts` → `outputFileTracingIncludes`) to `/tmp/hearth.db`.
   - Otherwise locally: `file:./dev.db`. A relative `file:` path is turned into an absolute path under the project folder, because Next.js may run from another working directory.
3. Logging: `error` + `warn` in development, `error` in production.

### Current architecture in one picture
```
Browser ──fetch──▶ /api/* route (src/app/api/**/route.ts)
                      │  checks session + permissions (next-auth JWT, src/lib/siteGate.ts, src/lib/roles.ts)
                      ▼
                  prisma (src/lib/prisma.ts) ──▶ SQLite file
                                                  local:  prisma/dev.db
                                                  Vercel: /tmp/hearth.db (per server instance, temporary)
```

> ⚠️ **On Vercel the database is temporary.** `/tmp` belongs to one server instance and is wiped on cold starts and redeploys. Each instance can also hold a different copy. Users, notes and manuals saved in production can disappear. This is the main reason for the Neon plan in section 6.

---

## 2. Current database structure

`npx prisma migrate diff --from-empty` on a PostgreSQL copy of the schema produces **21 tables, 25 foreign keys and 17 unique/normal indexes**. The same models exist in SQLite.

### 2.1 Models at a glance

| Model | Purpose | Used by (API) | Status |
|---|---|---|---|
| `User` | Accounts, role, status, permissions, preferences | auth, `/api/admin/users`, `/api/user/profile`, `/api/me/prefs`, `/api/settings` | active |
| `Manual` | Saved manuals: official (SHARED) and private, with chapters inside | `/api/manuals`, `/api/manuals/[slug]`, `/api/admin/manuals/migrate` | active (new) |
| `ManualContent` | Per-user manual preferences; also old-format manual data kept for migration | `/api/manuals/content`, migration | active |
| `ManualHighlight` | Highlights in manual chapters | `/api/highlights` | active |
| `PasswordResetToken` | Password-reset codes and reset sessions | `/api/auth/forgot`, `/verify-code`, `/reset` | active |
| `SiteConfig` | One row (`id = "site"`) with global room on/off flags | `/api/admin/features`, `src/lib/siteGate.ts`, `/api/me/prefs` | active |
| `Note` | User notes | `/api/notes`, `/api/settings` | active |
| `ShowcaseItem` | Showcase Wall items | `/api/showcase`, `/api/settings` | active |
| `LifeLabAttempt` | Life Lab answers, scores and XP | `/api/life-lab` | active |
| `Badge`, `Streak` | Gamification | `/api/notes`, `src/lib/trailProgressActions.ts`, `/api/settings` | active |
| `Trail`, `Chapter`, `Progress` | Older "trails" learning paths (not the manuals) | `/api/trails`, `/api/trails/[slug]`, `/api/progress/toggle`, `/api/user/dashboard` | legacy; filled only by `prisma/seed.ts` |
| `ChapterFeedback`, `ChapterMarginNote` | Feedback and notes on trail chapters | `/api/chapters/feedback`, `/api/chapters/margin-notes` | legacy |
| `TrailCertificate` | Certificates for finished trails | `/api/certificates/generate` | legacy |
| `Book`, `ReadingProgress`, `Bookmark`, `Highlight` | Planned library reader | none | **unused** (no API or UI) |

> **Manual chapters are not database rows.** The built-in manuals live as TypeScript files in `src/app/manuals/types/<slug>/part-N/chapter-M.ts`. Chapters of saved manuals live inside `Manual.data` (JSON). The `Chapter` model belongs to the older trails feature.

### 2.2 Fields, keys and relationships

Text columns marked *JSON* hold a JSON string, because SQLite has no JSON column type.

**User**: PK `id` (uuid)
| Field | Type | Notes |
|---|---|---|
| `email` | String, **unique** | Also the username; the admin's is `admin` |
| `phone` | String?, **unique** | Stored as `+<country><number>` (`src/lib/identity.ts`). Several rows may have NULL |
| `passwordHash` | String? | bcrypt. NULL for Google-only accounts |
| `role` | String, default `USER` | `ADMIN` (exactly one, `admin`), `MANAGER`, `EDITOR`, `USER` |
| `status` | String, default `ACTIVE` | `PENDING` / `ACTIVE` / `REJECTED`. Signup creates `PENDING` |
| `permissions` | String *JSON* | `{canCreate, canEdit, canDelete, canMerge, canReorder, canUseAI}` |
| `theme`, `featureToggles`, `pulseCheck`, `prefs` | String / *JSON* | UI preferences |
| `mustChangePassword` | Boolean | Always reset to false by `ensureSeedAdmin()` |
| `image`, `name`, `createdAt`, `lastActiveAt` | — | — |

**Manual**: PK `id` (`manual-<slug>`)
| Field | Type | Notes |
|---|---|---|
| `slug` | String, **unique** | URL `/manuals/<slug>`. Never rename |
| `source` | String | `BUILTIN` (official manual in code; row = admin's official edits) or `USER` (made in the app; row = whole manual) |
| `visibility` | String | `SHARED` (everyone signed in reads) or `PRIVATE` (owner + admin) |
| `ownerId` | String? → **FK `User.id`**, cascade delete | NULL for `BUILTIN` |
| `createdById` | String? | Who created the row. Plain column, no FK |
| `data` | String *JSON* | `ManualItem` with `chapters[]`, or official edits |
| `version` | Int, default 1 | Goes up by 1 on every save; used to reject stale saves |
| `createdAt`, `updatedAt` | DateTime | — |
| Indexes | `@@index([visibility])`, `@@index([ownerId])` | — |

**ManualContent**: composite PK `(userId, key)`, `userId` → FK `User.id` (cascade). `value` is a JSON string. Writable keys are `hearth_hidden_manual_slugs` and `hearth_manual_categories`. The old keys `hearth_user_manuals_v1` and `hearth_manual_custom_data_<id>` are read-only and kept for the migration. `hearth_manuals_migrated_v2` marks a user whose migration has run. Allowed keys are listed in `src/lib/manualContent.ts`.

**Other models (key facts only)**
| Model | PK | Foreign keys (all cascade unless noted) | Unique / index |
|---|---|---|---|
| `Trail` | uuid | — | `slug` unique |
| `Chapter` | uuid | `trailId` → Trail | `(trailId, order)` unique |
| `Progress` | uuid | `userId` → User, `chapterId` → Chapter | `(userId, chapterId)` unique |
| `Note` | uuid | `userId` → User; `trailId` → Trail (**SetNull**) | — |
| `ChapterFeedback` | uuid | `userId`, `chapterId` | `(userId, chapterId)` unique |
| `ChapterMarginNote` | uuid | `userId`, `chapterId` | — |
| `ShowcaseItem` | uuid | `userId`; `trailId` (**SetNull**) | — |
| `TrailCertificate` | uuid | `userId`, `trailId` | `certificateCode` unique; `(userId, trailId)` unique |
| `Streak` | uuid | `userId` | `userId` unique (one per user) |
| `Badge` | uuid | `userId` | — |
| `Book` | uuid | — | — |
| `ReadingProgress` | uuid | `userId`, `bookId` | `(userId, bookId)` unique |
| `Bookmark`, `Highlight` | uuid | `userId`, `bookId` | — |
| `ManualHighlight` | `id` (sent by the client) | `userId` | index `(userId, chapterId)`. `chapterId` is a string id from the chapter files, **no FK** |
| `LifeLabAttempt` | cuid | `userId` | index `(userId, arenaId)` |
| `SiteConfig` | `id` default `"site"` | — | single row |
| `PasswordResetToken` | uuid | **none** (`email` is a plain string) | `token` unique; index `(email, kind, createdAt)` |

### 2.3 How users, roles, permissions, manuals and chapters are stored
- **Users and roles**: one `User` row each. `role` and `status` are plain strings, and `permissions` is a JSON string. `effectivePermissions()` in `src/lib/permissions.ts` turns role + JSON into the final permission flags. The single admin (`admin`) is created or repaired by `ensureSeedAdmin()` in `src/lib/auth.ts` on every sign-in and registration. Any other `ADMIN` row is demoted to `MANAGER`.
- **Manuals**:
  - Built-in content lives in code under `src/app/manuals/types/`.
  - The admin's official edits to built-ins live in a `Manual` row with `source=BUILTIN`, `visibility=SHARED`.
  - Manuals made in the app are `Manual` rows with `source=USER`: `SHARED` if the admin published them, `PRIVATE` for a learner's own.
- **Chapters**: inside `Manual.data.chapters`, in display order, each with a unique `id`. The API refuses duplicate chapter ids. Because chapters are part of their manual, they follow the manual's permissions.
- **Not in the database**: reading progress per manual, pins, theme and resume position stay in the browser (`localStorage`, per user). See `docs/Manual/DATABASE_AND_API.md`.

---

## 3. Retrieval and operations (current)

### 3.1 General pattern
- Every user-data route gets the user from the **session** (next-auth JWT), never from the request body. The helpers are:
  - `requireSessionUser()` in `src/lib/apiSession.ts`
  - `gateUser()` in `src/lib/siteGate.ts`, which also checks room flags and permissions
  - `requireAdmin()` / `requirePermission()` in `src/lib/roles.ts`
- Signed-out calls to `/api/*` get JSON 401 from `src/proxy.ts`.
- Reads use `findMany` / `findUnique` filtered by `userId`. Creates use `create` or `upsert`. Updates and deletes use `update` / `updateMany` / `deleteMany` with `userId` in the `where`, so a user can't touch another user's rows.

### 3.2 Routes and the Prisma calls they make
| Route | Models | Operations |
|---|---|---|
| `src/lib/auth.ts` (sign-in) | User | findUnique, create, update, updateMany (`ensureSeedAdmin`) |
| `/api/auth/register` | User | findUnique, create (status `PENDING`) |
| `/api/auth/forgot`, `/verify-code`, `/reset`, `/change-password` | PasswordResetToken, User | create, findFirst/findMany/findUnique, update/updateMany, deleteMany |
| `/api/admin/users` | User | findMany, findUnique, update (approve, role, permissions) |
| `/api/admin/features` | SiteConfig | upsert |
| `/api/user/profile`, `/api/me/prefs` | User, SiteConfig | findUnique, update, upsert |
| `/api/manuals` | Manual (+ migration) | findMany, create |
| `/api/manuals/[slug]` | Manual | findUnique, create, updateMany (version check), delete |
| `/api/manuals/content` | ManualContent | findMany, findUnique, count, upsert, deleteMany |
| `/api/admin/manuals/migrate` | ManualContent, Manual | findMany (distinct), groupBy, create |
| `/api/highlights` | ManualHighlight | findMany, findUnique, upsert, deleteMany |
| `/api/notes` | Note, Badge | findMany, count, create, deleteMany |
| `/api/showcase` | ShowcaseItem | findMany, findFirst, count, create, update, deleteMany |
| `/api/life-lab` | LifeLabAttempt | findMany, create |
| `/api/settings` (reset my data) | Note, Progress, ShowcaseItem, ChapterMarginNote, Streak, User | deleteMany, updateMany, update |
| `/api/trails`, `/api/trails/[slug]`, `/api/progress/toggle`, `/api/user/dashboard`, `/api/certificates/generate`, `/api/chapters/*` | trail models | reads + create/delete of progress, feedback, notes, certificates |

The full request/response details for each route are in Swagger at `/api-docs` (spec: `src/lib/openapi.ts`).

### 3.3 Ownership and isolation rules
- Personal tables (`Note`, `ShowcaseItem`, `ManualHighlight`, `LifeLabAttempt`, `ManualContent`, `Progress`, …) are always filtered by the session's `userId`.
- `Manual` follows `src/lib/manualAccess.ts`:

| Who | SHARED (official) | Own PRIVATE | Someone else's PRIVATE |
|---|---|---|---|
| Admin | read, create, edit, delete (built-ins: edit only) | all | read, edit, delete |
| Learner | read | create (Create permission), edit (Edit), delete (Delete) | **404**, so the API doesn't reveal it exists |

- `ownerId`, `visibility` and `source` are set by the server and stripped from request bodies (`cleanManualData`).
- `/api/manuals/chapter` (writes built-in chapter `.ts` files, local dev only) is admin-only.

### 3.4 How manuals and chapters are loaded and saved
1. On sign-in `src/components/Providers.tsx` calls `syncManualContent()` (`src/app/manuals/features/local-storage.ts`).
2. That loads preferences from `/api/manuals/content`, then `GET /api/manuals?scope=all`. `scope=all` only has an effect for the admin.
3. The first `GET /api/manuals` for a user runs `migrateUserManualContent()` (`src/lib/manualStore.ts`) once.
4. The browser keeps a cache (`hearth_manuals_db_v2::<userId>`) so pages can read without waiting. The database copy always wins.
5. Creating a manual: `POST /api/manuals`. The slug gets `-2`, `-3`, … if it is taken.
6. Editing a manual (title, tags, chapters): the cache is updated and `PUT /api/manuals/<slug>` with `{ baseVersion, data }` is sent after 600 ms, or when the tab closes.
7. Deleting: `DELETE /api/manuals/<slug>`. If the server refuses, the manual is put back in the list and a message is shown.

### 3.5 Transactions and version checks
- **Version check (optimistic locking)** in `src/app/api/manuals/[slug]/route.ts`:
  - The save runs `prisma.manual.updateMany({ where: { slug, version: baseVersion }, data: { …, version: baseVersion + 1 } })`.
  - If no row matched, someone saved first: the API answers **409** with the newer copy and nothing is overwritten.
- **Transactions**: no `prisma.$transaction`, `$queryRaw` or `$executeRaw` anywhere in `src/` (checked with grep). Each request makes one or a few separate queries.
- **The migration is not one transaction.** It is safe to re-run because it skips rows that already exist and writes a marker row at the end.

---

## 4. Prisma and migration history (current)

- **No migration files.** There is no `prisma/migrations/` folder. Schema changes are applied with `prisma db push`, which makes the database match `schema.prisma` directly.
- **Where it runs**:
  - `npm run build` = `export DATABASE_URL=${DATABASE_URL:-file:./dev.db} && prisma generate && prisma db push && next build`.
  - On Vercel this creates an empty `prisma/dev.db` during the build, which is then bundled and copied to `/tmp` at runtime.
- **Schema history** is only in git (`git log -p prisma/schema.prisma`). Recent changes:
  - `User.phone` (unique) — PR #74
  - `ManualContent` — PR #75
  - `Manual` — PR #76
- **Status checks run for this doc** (read-only):
  - `npx prisma validate` → valid.
  - `npx prisma migrate diff --from-url file:<project>/prisma/dev.db --to-schema-datamodel prisma/schema.prisma --exit-code` → **exit 0, no drift** on the local `dev.db`.
  - Production can't be checked: its file is temporary and per instance.
- **Concerns**
  - `db push` refuses changes that would lose data (for example adding a unique column to a table with duplicate values) unless `--accept-data-loss` is passed. Never pass that flag against data you want to keep.
  - Without migration files there is no record of *how* a database got to its current shape. That is fine for throwaway SQLite, but **not** for a permanent Postgres database (see section 6).
- **Backup and recovery today**
  - Local: the database is the file `prisma/dev.db` (gitignored). Stop the dev server and copy the file to back it up; copy it back to restore.
  - Production (Vercel): **no backup is possible or meaningful**, because the data is temporary.

---

## 5. Environment variables

Real values live in `.env` (gitignored) locally and in **Vercel → Project → Settings → Environment Variables** for preview and production. **Never commit real values.** All examples below are placeholders.

### Today (SQLite)
| Variable | Required | Purpose | Example |
|---|---|---|---|
| `DATABASE_URL` | no | SQLite file. Unset → `file:./dev.db` locally, `file:/tmp/hearth.db` on Vercel | `file:./dev.db` |
| `VERCEL` | set by Vercel | Triggers the `/tmp` fallback | (automatic) |
| `SEED_ADMIN_PASSWORD` | no | Password for a newly created `admin` account (8+ characters) | `<choose-a-strong-password>` |
| `SEED_CONFIRM`, `SEED_DEMO_PASSWORD` | only for the local seed | `yes` allows the destructive seed; the second (8+ characters) lets the demo account sign in. Never set them in Vercel | `yes`, `<local-only-password>` |
| `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | yes in production | Sign-in sessions; not database, but every DB route needs a session | `<random-32+-chars>`, `https://<your-app>.vercel.app` |

Other app variables (email, AI, Google) are listed in `docs/Manual/SETUP_AND_DEPLOYMENT.md`.

### Planned (Neon), not in use yet
| Variable | Purpose | Example placeholder |
|---|---|---|
| `DATABASE_URL` | **Pooled** connection the app uses at runtime (Neon host contains `-pooler`) | `postgresql://<user>:<password>@<endpoint>-pooler.<region>.aws.neon.tech/<db>?sslmode=require&pgbouncer=true&connect_timeout=15` |
| `DIRECT_URL` | **Direct** (non-pooled) connection for schema changes (`prisma migrate`) | `postgresql://<user>:<password>@<endpoint>.<region>.aws.neon.tech/<db>?sslmode=require` |

| Environment | Planned setting |
|---|---|
| Development | Your own Neon **branch** (or local Postgres). Never the production database |
| Preview (Vercel) | A separate Neon branch, e.g. `preview`, so pull-request builds can't change production data |
| Production | Neon main branch. Values set only in Vercel's *Production* scope |

---

## 6. Neon PostgreSQL migration (planned, not started)

Nothing in this section has been done. Each step marked **🔐 Approval** waits for the project owner.

### 6.1 What has to change in the code
1. **`prisma/schema.prisma`**
   ```prisma
   datasource db {
     provider  = "postgresql"
     url       = env("DATABASE_URL")
     directUrl = env("DIRECT_URL")
   }
   ```
   The models need no changes: the schema was validated as-is with `provider = "postgresql"` (`npx prisma validate` passed on a copy). The generated SQL uses `TEXT`, `INTEGER`, `BOOLEAN`, `DOUBLE PRECISION` and `TIMESTAMP(3)`.
2. **`src/lib/databaseUrl.ts`**: the SQLite fallbacks (`file:./dev.db`, `/tmp/hearth.db`, copying the bundled file) must go. Production should fail clearly when `DATABASE_URL` is missing.
3. **`next.config.ts`**: remove `outputFileTracingIncludes` for `./prisma/dev.db`.
4. **`package.json` build script**: replace `prisma db push` with `prisma migrate deploy`. `db push` on every deploy is risky against a permanent database, and preview builds would push to whatever database they point at.
5. **Create a first migration ("baseline")** against an *empty* Neon branch: `npx prisma migrate dev --name init`. Commit the generated `prisma/migrations/` folder. From then on every schema change is a reviewed migration file. No `prisma migrate resolve --applied` "baselining" is needed: the current production schema lives in temporary SQLite and is not carried over, and Neon starts empty, so `init` simply creates every table.
6. **Smoke and check scripts** (`scripts/smoke-auth.sh`, `scripts/check-manual-migration.sh`) assume a throwaway SQLite file. They would need a throwaway Neon branch or local Postgres. Their SQL is quoted so Postgres should accept it (not run there yet). `check-missing-user.sh` deliberately refuses anything but a `*smoke*.db` file, so its guard must be extended for a test branch.

### 6.2 Things that behave differently in Postgres
- **Case sensitivity**: Postgres compares text case-sensitively. The code already lowercases email lookups (`src/lib/identityDb.ts`), and no query uses `contains`/`mode: "insensitive"`, so nothing found needs changing. Re-test sign-in with mixed-case emails.
- **JSON stored as text**: works the same. Switching to `Json` columns later is optional and would need code changes.
- **Unique + NULL**: Postgres, like SQLite, allows many NULL `phone` values.
- **Connections**: serverless functions open many short connections, so use the **pooled** URL for the app and the **direct** URL for migrations. `pgbouncer=true` is needed with Prisma 5 on a pooled URL.
- **Cold starts**: Neon can pause an idle database. The first query may take a few seconds, which is why the example includes `connect_timeout`.

### 6.3 Data: export and import
- **Production today has no permanent data to move.** It lives in a temporary `/tmp` file per instance. The realistic plan is to **start Neon empty**: the admin account is recreated by `ensureSeedAdmin()`, and users sign up again (or the admin recreates them).
- **Optional: copy a local SQLite file** (e.g. a `dev.db` with test content). **🔐 Approval**, and only into a non-production branch first:
  1. Back up the SQLite file (copy it).
  2. Create the tables in Neon with the baseline migration (6.1 step 5).
  3. Copy rows table by table, parents first (`User`, `Trail`, `Book`, `SiteConfig` → then the tables that point to them). Use a small one-off script with two Prisma clients, or a tool such as `pgloader`. The tool is the owner's choice; it is not part of the repo.
  4. Never import `PasswordResetToken` (short-lived codes).

**What production data exists today, and can it be kept?** Production writes go to `/tmp/hearth.db` inside whichever Vercel server instance handled the request. Nobody can download that file. Each instance has its own copy, and it is wiped on cold starts and on every deploy (the last one was the #76 deploy). So there is **no reliable way to export current production data**. What exists is at most what users entered since their instance last started, and it is already being lost regularly. Options, for the owner to decide:
- (a) Start Neon empty and tell users to sign up again. The admin account is recreated automatically.
- (b) Before switching, add an admin-only export endpoint (JSON of users, manuals, notes …) and call it a few times. Only rows on the instance that answers are captured, so this is a best-effort partial copy.
- Manuals are also cached in users' browsers (`hearth_manuals_db_v2`), but the app deliberately does **not** re-upload that cache, so it can't be used as a backup without new code.

**Sessions** are next-auth JWT cookies, not database rows, so there is nothing to migrate. After the switch, cookies for users who are not in Neon are treated as signed out, so everyone signs in again.

### 6.4 Verifying records and relationships
After any import, on the Neon branch:
- Row counts per table must match the source (`SELECT count(*) FROM "User";` … one per table, or Prisma Studio).
- Foreign keys are enforced by Postgres, so an import that breaks a relationship fails loudly.
- Spot checks:
  - `admin` exists with role `ADMIN` and status `ACTIVE`.
  - Every `Manual` with `visibility='PRIVATE'` has an `ownerId`.
  - Every `Manual.slug` opens in the app.
- Run the smoke test against the branch, then sign in by hand as the admin and as a learner.

### 6.5 Rollback
- Keep the SQLite version deployable: do the switch in its own PR, so reverting that PR plus restoring the old Vercel env values brings SQLite back.
- Before each production schema migration, create a Neon **branch** (an instant copy) or rely on Neon's point-in-time restore. Restoring means pointing `DATABASE_URL` at that branch or restoring the main branch.
- Data written to Neon after the switch would be lost on a rollback to SQLite. Decide before switching whether that is acceptable.

### 6.6 Steps that need the owner's approval
1. 🔐 Create the Neon account/project and choose a region (close to the Vercel functions).
2. 🔐 Add `DATABASE_URL` and `DIRECT_URL` to Vercel, per environment. The assistant never types secrets.
3. 🔐 Merge the PR that switches the provider, removes the SQLite fallbacks and changes the build to `migrate deploy`.
4. 🔐 Run the first `migrate deploy` against production.
5. 🔐 Any data import, and whether to start empty.
6. 🔐 Turn on Neon branches for previews.

---

## 7. Safety and security

- **Isolation**: every personal row is read and written with the session's `userId`. Private manuals answer 404 to other users. The rules have automated checks in `scripts/smoke-auth.sh` (96 checks) and `src/lib/manualAccess.check.ts`.
- **Permissions**: enforced on the server (`src/lib/manualAccess.ts`, `gateUser`, `requireAdmin`). The UI only mirrors them.
- **Foreign keys**: user-owned tables cascade-delete with their user. There is currently **no API that deletes users**; the admin rejects them instead. `Note.trailId` and `ShowcaseItem.trailId` are set to NULL when a trail is deleted.
- **Duplicates**:
  - Prevented by unique constraints (`email`, `phone`, `Manual.slug`, `(userId, key)` …).
  - Prevented for manuals by the version check and the chapter-id check.
  - Not prevented: the migration may create a second copy when an old browser-only manual's slug was already given to a different manual. That is rare; see Pending.
- **Backups**: none today, because production data is temporary. With Neon, use point-in-time restore plus a manual branch before every migration.
- **Destructive commands, never run against real data**:
  - `prisma db push --accept-data-loss`
  - `prisma migrate reset`
  - `npx tsx prisma/seed.ts` (it starts by **deleting** users, notes, trails, …; it now refuses non-local databases and needs `SEED_CONFIRM=yes`)
- **Production protection**:
  - Development and preview must never use the production URL.
  - Secrets only in Vercel or `.env`.
  - Destructive SQL only after a branch or backup exists.

---

## 8. Maintenance and troubleshooting

### 8.0 How to open the database (step by step)

**A. Your local database (on your computer)**
1. Open PowerShell in the project folder (`hearth-learn`).
2. Run:
   ```powershell
   $env:DATABASE_URL="file:./dev.db"
   npx prisma studio
   ```
3. Open http://localhost:5555 in your browser.
4. Click a table to see its rows, e.g. `User`, `Manual`, `ManualContent`, `Note`.
5. Stop it with **Ctrl+C** in PowerShell.

Tips:
- Changes made in Prisma Studio are real. Use it to **look**; don't edit rows unless you mean to.
- If Studio shows empty tables or "table does not exist", create the tables first with `npx prisma db push` (same `DATABASE_URL`).
- `prisma/dev.db` is only on your computer. It is **not** the live website's database, and changes there don't appear on the live site.

**B. The live production database (hearth-learn.vercel.app), today**
- You **can't** open it directly: no Prisma Studio, no SQL dashboard. It is a temporary SQLite file inside Vercel's servers (section 1), with no address to connect to, and it is wiped on every deploy and restart.
- To see live data, go through the app as the admin:
  - **`/admin`**: all users, their status, roles and permissions.
  - **`/api-docs`** (Swagger): call the APIs. For example, `GET /api/admin/manuals/migrate` is a read-only dry run that shows counts of shared and private manuals.

**C. After the move to Neon PostgreSQL (planned, section 6)**
1. Go to https://console.neon.tech and open the Hearth Learn project.
2. Pick the branch (e.g. `main` = production, `preview`/`dev` = test) and the database.
3. Open the **SQL Editor** and run read-only queries, for example:
   ```sql
   SELECT id, email, role, status FROM "User";
   SELECT slug, source, visibility, "ownerId" FROM "Manual";
   ```
   Table and column names keep their capital letters, so wrap them in double quotes.
4. Prisma Studio also works against Neon: set `DATABASE_URL` to the Neon connection string in your local `.env` (never commit it) and run `npx prisma studio`. Be careful: on the production branch, edits are live.

Your local database, Vercel preview and Vercel production are **separate databases**. Data never copies between them automatically.


| Task | Command (local) | Notes |
|---|---|---|
| Check the schema | `npx prisma validate` | Read-only |
| Format the schema | `npx prisma format` | Rewrites `schema.prisma` |
| Regenerate the client | `npx prisma generate` | After schema changes |
| Apply the schema to local SQLite | `npx prisma db push` | Refuses data loss unless forced |
| Compare a DB with the schema (drift) | `npx prisma migrate diff --from-url "file:<abs path>/prisma/dev.db" --to-schema-datamodel prisma/schema.prisma --exit-code` | Exit 0 = matches, 2 = differences. Read-only |
| Browse records | `npx prisma studio` | Opens a local web UI. Be careful: edits are real |
| Run a SQL file | `npx prisma db execute --file <file.sql> --schema prisma/schema.prisma` | Writes; only on throwaway databases |
| Migration status (after Neon) | `npx prisma migrate status` | Shows which migrations ran |
| Throwaway test DB | `DATABASE_URL="file:./smoke.db" npx prisma db push`, then `npx next dev -p 3123` | Used by the smoke scripts |

**Inspecting saved manuals without SQL**: sign in as the admin and call `GET /api/admin/manuals/migrate`. It is a dry run that shows counts by source and visibility. Swagger at `/api-docs` can call it.

**Connection errors**
| Symptom | Likely cause | Fix |
|---|---|---|
| `SQLITE_CANTOPEN` | Relative `file:` path resolved from the wrong folder | Use an absolute path, or let `databaseUrl.ts` resolve it (don't bypass `src/lib/prisma.ts`) |
| `The table … does not exist` | Schema not applied to this DB file | `npx prisma db push` with the same `DATABASE_URL` |
| Data "disappears" on Vercel | Temporary `/tmp` SQLite | Expected today; fixed by Neon |
| `EPERM … query_engine` on Windows during `prisma generate` | Dev server holds the engine file | Stop the dev server, run it again |
| Neon (planned): `P1001 can't reach database` | Paused compute or wrong host | Retry, raise `connect_timeout`, check the `-pooler` host |
| Neon (planned): `prepared statement already exists` | Pooled URL without `pgbouncer=true` | Add `pgbouncer=true` to `DATABASE_URL` |

**Backup and restore (safe way)**
- SQLite: stop the server, then copy `prisma/dev.db` → `dev.db.bak`. To restore, stop the server and copy it back.
- Neon (planned): create a branch before risky work, then restore with point-in-time restore or by switching to the branch. Optionally take a `pg_dump` with the direct URL into a file kept outside git.

---

## 9. Pending tasks

**Issues found during this review**
- 🔴 Production database is temporary (Vercel `/tmp` SQLite). Data loss on cold start or redeploy. → Neon plan above.
- 🟠 `npm run build` runs `prisma db push` on every deploy. That's acceptable for SQLite, but unsafe for a permanent database.
- 🟠 No migration history (`prisma/migrations/` missing).
- 🟡 Unused models: `Book`, `ReadingProgress`, `Bookmark`, `Highlight`. The trail models are legacy and only seeded locally. Removing them is a destructive schema change and needs approval.
- 🟡 `PasswordResetToken.email` and `Manual.createdById` have no foreign key (by design; documented).
- 🟡 JSON is stored as text (`permissions`, `prefs`, `Manual.data` …). There is no database-level validation; the API validates instead.
- 🟡 App-made manuals keep a second copy of their chapters in `data.customData`, which doubles the row size.
- 🟡 Migration edge case: a duplicate manual can appear when an old browser-only manual's slug was renamed by the server migration.

**Neon setup requirements**: Neon project and region, pooled and direct URLs in Vercel per environment, schema/provider PR, baseline migration, build switched to `migrate deploy`, preview branch.

**Unresolved compatibility issues**: test scripts need a Postgres target (6.1 step 6). Case-sensitivity needs re-testing; the cold-start latency budget needs checking. No Postgres tooling is installed on the dev machine (`docker`, `psql`, `pg_dump` not found), so testing needs a Neon test branch or an install.

**Fixed 2026-12-22 (stage 1)**:
- **Sessions whose user is gone.** When a cookie's user id is not in the database, the `jwt` callback in `src/lib/auth.ts` marks the session `MISSING` and drops its role, permissions and id. APIs answer 401 and pages go to `/login?expired=1`. Before, the cookie's old role was trusted and writes failed with foreign-key errors. Check: `scripts/check-missing-user.sh`.
  - *Side effect until Neon:* on Vercel's temporary database, people are now signed out whenever the database resets or another server instance answers. Before, they stayed "signed in" to an account that no longer existed.
- **Seed script.** `prisma/seed.ts` refuses to run in production, on Vercel, on a non-local database, or without `SEED_CONFIRM=yes` (`prisma/seedGuard.ts`). The demo account can only sign in when `SEED_DEMO_PASSWORD` is set; no password for it is written in the code. Production never needs the seed: `ensureSeedAdmin()` creates the admin.
- **Migration check SQL** uses quoted table and column names, which both SQLite and Postgres accept. It has only been run on SQLite.

**Future improvements**: `Json` columns for JSON fields; an index on `Manual(source)` if the table grows; `$transaction` around the multi-step migration; scheduled cleanup of expired `PasswordResetToken` rows (today only `purgeExpiredResetTokens` in `src/lib/mail.ts`, called during reset flows); a user-delete flow with clear cascade rules.
