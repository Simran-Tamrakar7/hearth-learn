# Known Issues and Limitations

Severity: 🔴 security/data · 🟠 functional · 🟡 docs/cleanup. Found by code reading on 2026-12-17. Fixed items are listed at the end.

## Security / data
- 🔴 **Production DB is ephemeral**: SQLite copied to `/tmp` on Vercel — users, notes, approvals are per-instance and lost on cold start/redeploy.

## Functional
- 🟡 Site flags `watchDesk`, `onboarding`, `analytics`, `chapterStudio` are defined but not consumed anywhere.
- 🟠 Prisma trail slugs don't match manual slugs; `/trails/[slug]` redirects to `/manuals/[slug]` → trail links from dashboard can 404.
- 🟠 `/api/settings` exists but the `/settings` page doesn't call it (settings use ThemeContext + `/api/me/prefs`).
- 🟠 Manual reading progress is localStorage-only: not synced across devices, doesn't count for streaks.
- 🟠 In-app chapter edits for builtins only persist where the filesystem is writable (local dev).
- 🟠 Library has no in-app reader; Prisma `Book/ReadingProgress/Bookmark/Highlight` models are unused.
- 🟠 `src/app/manuals/[slug]/page.tsx` is ~2,600 lines — high regression risk; change surgically.
- 🟡 `npm run build` uses POSIX `export` — fails in Windows cmd/PowerShell.
- 🟡 `src/lib/databaseUrl.check.ts` fails on Windows (path separator assertions); passes logic on POSIX only — pre-existing.
- 🟡 `package.json` has no `prisma.seed` entry, so `npx prisma db seed` cannot run; use `npx tsx prisma/seed.ts`.

## Stale documentation (older `docs/`)
- `docs/architecture.md` says 65 manuals in `src/app/manuals/_content/<slug>/data.js` — actual: 6 builtins under `src/app/manuals/types/<slug>/`.
- `docs/audit-findings.md` describes a pre-refactor tree (`src/lib/pathwise-data`, `manualsData.ts`, etc.) — historical only.
- `docs/local-dev.md` lists check scripts under `src/app/manuals/_lib/` (deleted) and `OPENAI_API_KEY` as only for manual generation (it powers all AI features).
- `docs/architecture.md`/`where-to-edit.md` list `/forgot-password`, `/signup` folders — they're now `/login/forgot-password`, `/login/signup` (legacy URLs redirect).
- `docs/where-to-edit.md` lists `/showcase` (`src/app/showcase/`) — no such folder exists in the tree.
- `docs/README.md` says "28 routes" — there are 29 `route.ts` files.

## Dead code
- `src/lib/_unused/*` (realBooks, bookParser, playwrightData) — not imported.
- `src/app/manuals/archive/testing-levels.js` — orphan.
- `public/guides/testing-types.html` — not in the reader path.

## Fixed (branch `fix/auth-hardening`, 2026-12-17)
- `POST /api/manuals/chapter` now requires `canEdit`.
- Hardcoded `NEXTAUTH_SECRET` fallback removed for production (`src/lib/authSecret.ts`); missing secret = sign-in disabled.
- Protected `admin` account no longer gets a default password in production (`SEED_ADMIN_PASSWORD`).
- Self-signup can no longer claim admin via `ADMIN_EMAIL` (previously anyone registering that address first became an active admin).
- Demo-user fallback removed: all user-data APIs require an `ACTIVE` session and only touch that user's rows.
- `requireSessionUser()` now accepts only status `ACTIVE` (was "not PENDING/REJECTED").
- Highlights: a user can no longer overwrite another user's highlight by reusing its id.
- Certificates require 100 % trail completion; codes use `crypto.randomUUID()` and the current year.
- Signup: 8-char minimum (same as reset), email format check, lowercase storage, name capped at 80 chars.
- Proxy returns JSON 401/403 for `/api/*` and also blocks non-admins from `/api/admin/*`.
- `/api/settings` reset no longer crashes when a user has no streak row.

## Still open (needs a product decision)
- AI endpoints (`ai/coach`, `ai/cv`, `ai/quiz`, `life-lab`) only need an active session; `canUseAI` gates manual generation only. Site room flags (`aiCoach`, `lifeLab`, …) hide UI but are not enforced by the APIs.
