# Architecture

## Tech stack (from `package.json`)

next 16.3.0 · react / react-dom 19.2.8 · next-auth ^4.24 · @prisma/client + prisma ^5.22 · tailwindcss ^4 (+ @tailwindcss/postcss) · framer-motion · lucide-react · bcryptjs · @dnd-kit/* · docx · html2pdf.js · file-saver · canvas-confetti · clsx · tailwind-merge · TypeScript 5 · ESLint 9 (`eslint-config-next`).

No test runner (no Jest/Vitest/Playwright in deps). No MDX/CMS.

## Folder map

```
/AGENTS.md, CLAUDE.md     AI entry points (CLAUDE.md just imports AGENTS.md)
/docs                     Older docs + this Manual/
/prisma                   schema.prisma, seed.ts
/public                   static assets, guides/testing-types.html (not in live reader path)
/scripts                  check-*.ts validators, manual rebuild/generate scripts, *-manual-data/*.json catalogs
/src/proxy.ts             Auth gate (Next 16 "proxy", replaces middleware)
/src/app                  One folder per URL (page.tsx). `_content/` = private data folders
/src/app/api              Route handlers (route.ts)
/src/app/manuals          Manual catalog, reader, block editor, ALL builtin manual content
/src/components           Shared UI: Providers, layout/Navbar, layout/PageTransition, ui/*
/src/context              ThemeContext (theme, accent, font size, feature toggles)
/src/lib                  auth, prisma, permissions, roles, prefs, mail, openai, helpers
/src/lib/_unused          Dead code — not imported
/src/types/next-auth.d.ts Session/JWT type augmentation (role, status, permissions)
```

Conventions inside `src/app`:
- `page.tsx` = screen; `page_details-code_routes.md` = per-folder map of files and APIs.
- `_content/_registry.ts` = explicit array of catalog items with `status: active|archived` (no glob scanning). `_content/_archive/` holds removed items.
- Files shared by several pages begin with a `HEADING: SHARED` comment listing their consumers.

## Request flow

1. **`src/proxy.ts`** runs on every non-static path:
   - Redirects legacy `/signup`, `/forgot-password`, `/reset-password` → `/login/...`.
   - Public: `/login*`, `/api/auth*`. Signed-in users hitting sign-in pages go to `/dashboard`.
   - No JWT → pages redirect to `/login?callbackUrl=<path>`; `/api/*` returns JSON **401**.
   - `token.status` ≠ `ACTIVE` → pages go to `/login?pending=1` or `?rejected=1`; APIs return JSON **403**.
   - `/admin*`, `/api/admin*`, `/api-docs`, `/api/openapi` with role ≠ `ADMIN` → page redirect `/dashboard?unauthorized=1`, API **403**.
   - Only real static files (path ending in `.ext`, not under `/api/`) skip the gate.
   - Secret comes from `authSecret()` (`src/lib/authSecret.ts`). In production a missing `NEXTAUTH_SECRET` means nobody is signed in (fail closed); locally a dev-only value is used.
2. Page (mostly client components) fetches `/api/*`.
3. Route handler resolves the user with one of:
   - `requireSessionUser()` / `resolveActorUserId()` (`src/lib/apiSession.ts`) — signed-in user with status `ACTIVE` only. There is **no demo-user fallback**: every row is written for, and read by, its owner.
   - `requireAdmin()` / `requirePermission(key)` (`src/lib/roles.ts`).
   - `gateUser({ feature, permission })` (`src/lib/siteGate.ts`) — active user + room flag on (admin bypasses) + permission. Used by AI, Life Lab and Notes routes.
4. Prisma client singleton `src/lib/prisma.ts`; DB URL resolved by `src/lib/databaseUrl.ts`.

## Auth & authorization

- `src/lib/auth.ts`: JWT strategy, custom pages under `/login`. Credentials provider (bcrypt) rejects PENDING/REJECTED. Google provider only registered when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set; new Google users are created `PENDING` unless admin email.
- **Exactly one admin**: the protected account with username/email `admin` (created by `ensureSeedAdmin()` in `src/lib/auth.ts`, password `admin` unless `SEED_ADMIN_PASSWORD` (8+ chars) is set — owner decision). `ADMIN_EMAIL` is no longer used. `ensureSeedAdmin()` also demotes any other `ADMIN`-role row to `MANAGER` and re-activates the admin if needed.
- Every signup (password or Google) is `PENDING` until the admin approves it and assigns a role.
- Roles: `ADMIN` (only the `admin` account) and the assignable presets in `permissions.ts` (`ASSIGNABLE_ROLES`, `ROLE_PRESETS`):

  | Role | Permissions preset |
  |---|---|
  | `USER` (Learner) | none (read only) |
  | `EDITOR` | canCreate, canEdit, canMerge, canReorder |
  | `MANAGER` | all six incl. canDelete, canUseAI |

  Assigning a role resets permissions to its preset; the admin can then toggle individual permissions. Status: `PENDING` | `ACTIVE` | `REJECTED`.
- Granular permissions (JSON on `User.permissions`): `canCreate, canEdit, canDelete, canMerge, canReorder, canUseAI`. Admin = all true. Client hook: `src/lib/useAuthz.ts`; kebab-menu helper `kebabItemsFor()`.
- Session carries `role`, `status`, `permissions` (see `src/types/next-auth.d.ts`).
- Client helpers: `useIsAdmin()`, `useAppUserId()`, `usePermissions()` in `src/lib/useAuthz.ts`.

## Client-side storage helpers
- `src/lib/userScope.ts`: every per-user localStorage key is stored as `<base>::<userId>` (`anon` when signed out) via `scopedKey()`, `readScopedRaw()`, `writeScopedRaw()`. Use these, not raw `localStorage`, so users on a shared browser don't see each other's data.
- `src/lib/userCatalog.ts`: user-added items + hidden built-ins for games, recipes and library (`readUserList`, `writeUserList`, `readHiddenIds`).
- `src/lib/readerMemory.ts`: recently viewed manuals, resume points, and pushes progress/pins to account prefs.

## Manuals subsystem (largest part of the code)

```
types/<slug>/part-N/chapter-M.ts  →  types/<slug>/chapters-manifest.ts (generated)
        →  manuals/registry.ts (MANUALS[])  →  manuals/[slug]/page.tsx (reader)
```
- Builtins (`KEPT_BUILTIN_SLUGS`): `playwright, testing-types, cypress, hearth-manual, jmeter, sql-qa`.
- `types/<slug>/toc.ts` = structure only; `meta.json` = manual metadata.
- `src/app/manuals/types.ts` = `ChapterRecord` shape.
- Chapter files may import **only** `import type { ChapterRecord } from "../../../types";` (enforced by `scripts/check-chapter-independence.ts`).
- `features/levels.ts` (+ `levels.check.ts`): chapter levels `beginner|intermediate|advanced|pro`, `normalizeLevel()` (maps legacy "Mid"/"expert"…), position-based default, filtering and level-aware prev/next. `features/useLevelFilter.ts`: per-user, per-manual saved level (key base `hearth_manual_level_filter_<manualId>` via `userScope`). `features/addManual.ts` (+ check): Add New validation and unique slugs.
- `features/`: `reader.tsx`, `ChapterFullContent.tsx`, `ChapterReaderPanels.tsx`, `catalog.tsx`, `categorization.tsx`, `export.tsx` (PDF/DOCX/print), `highlights.tsx`, `insightBoxes.tsx`, `local-storage.ts`, `mdTables.ts`.
- `features/blocks/`: typed content blocks (`types.ts`, `registry.tsx`, `BlockShell`, `BlockEditor`, `BlockViews`, `BlockBodies`, `ColumnsEditor`, `FormattedField`, `blockLayout.ts`).
- `features/edit/`: `ChapterContentEditor`, `LessonContentEditor`, `chapterDisk.ts` (calls `/api/manuals/chapter` to write chapter files), `editHistory.ts`, `lessonFormat.ts`.
- Catalog JSON sources for big manuals: `scripts/{cypress,jmeter,sql-qa}-manual-data/pNN.json` → `scripts/rebuild-*-manual.mjs`.

## Shared UI

`src/components/Providers.tsx` (SessionProvider + ThemeProvider etc.), `layout/Navbar.tsx`, `layout/PageTransition.tsx`, `ui/{Badge,Button,Card,Checkmark,PasswordInput,PinButton,ProgressBar,Toast,WatchDesk}.tsx`. Root layout: `src/app/layout.tsx`, global CSS `src/app/globals.css`.

## Deployment shape

Vercel, git-triggered (`vercel.json`). `next.config.ts` bundles `prisma/dev.db` into output; at runtime on Vercel it is copied to `/tmp/hearth.db` (per-lambda, **non-persistent**). See SETUP_AND_DEPLOYMENT.md.
