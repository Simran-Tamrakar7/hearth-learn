# Known Issues and Limitations

Severity: 🔴 security/data · 🟠 functional · 🟡 docs/cleanup. Found by code reading on 2026-12-17. Fixed items are listed at the end.

## Security / data
- 🔴 **Production DB is ephemeral**: SQLite copied to `/tmp` on Vercel — users, notes, approvals are per-instance and lost on cold start/redeploy.

## Functional
- 🟠 A relative `DATABASE_URL` such as `file:./dev.db` (also the default) points to two files: Prisma CLI uses `prisma/dev.db`, but `src/lib/databaseUrl.ts` resolves it to `dev.db` in the project folder. On a fresh clone every database call then fails with "table does not exist". Found 2026-12-29 by following the setup steps. Workaround: use an absolute path. Code fix not done.
- 🟡 Site flags `watchDesk`, `onboarding`, `analytics`, `chapterStudio` are defined but not consumed anywhere.
- 🟡 `src/app/admin/page.tsx` has 2 pre-existing `react-hooks/set-state-in-effect` lint errors (fetch-in-effect pattern).
- 🟠 Prisma trail slugs don't match manual slugs; `/trails/[slug]` redirects to `/manuals/[slug]` → trail links from dashboard can 404.
- 🟠 `/api/settings` exists but the `/settings` page doesn't call it (settings use ThemeContext + `/api/me/prefs`).
- 🟠 Manual reading progress is localStorage-only: not synced across devices, doesn't count for streaks.
- 🟠 In-app chapter edits for builtins (admin only) are also written to the repo's `.ts` chapter files via `/api/manuals/chapter` only where the filesystem is writable (local dev). The official copy is always saved to the database (`Manual`).
- 🟠 Saving an edit to a builtin manual in local dev rewrites that chapter's `.ts` file through `/api/manuals/chapter` (`chapterDisk.ts`), re-ordering keys and dropping `phase` / `partName`. Check `git diff` after editing builtins locally and revert unintended chapter-file changes.
- 🟠 No migration history (`prisma/migrations/` missing) and `npm run build` runs `prisma db push` on every deploy — fine for throwaway SQLite, unsafe for a permanent database. Plan in [`docs/Database/DATABASE.md`](../Database/DATABASE.md) §6.
- 🟠 On Vercel's temporary database, users are signed out whenever the database resets or another server instance answers, because sessions of missing users are no longer trusted. Ends with a permanent database — see [`docs/Database/DATABASE.md`](../Database/DATABASE.md) §6.
- 🔴 **Production database is temporary.** On Vercel the SQLite file lives in `/tmp` and is reset on cold starts, so account data (users, notes, manuals, …) can disappear. Since the database is now the source of truth for manuals, the browser cache does **not** re-upload them after a reset (that would also bring back manuals deleted on another device) — only manuals from the old browser-only format are uploaded once. Permanent fix: a hosted database (e.g. Turso/libSQL or Postgres) — owner decision, needs an account and a `DATABASE_URL`.
- 🟡 Learners need the **Create** permission (Editor/Manager role, or set by the admin) to make private manuals, and **Edit/Delete** to change/delete them. A plain Learner can read the Learning Library only. Decide whether every learner should get private manuals by default.
- 🟡 There is no "publish a private manual to the Library" or "change owner" action — by design (only the admin creates shared manuals). Moving one would need an admin-only endpoint.
- 🟡 After a save is rejected as stale (409), the open editor keeps showing the user's version until the page is reloaded (the toast says so). The database copy is not overwritten.
- 🟡 Learners' old personal edits of built-in manuals (from the previous per-user version) are kept in `ManualContent` but no longer shown, because official manuals are now the same for everyone.
- 🟡 App-made manuals keep their edits in `data.customData` next to `data.chapters` (same shape as before) — the chapter list is stored twice per manual. Harmless, but doubles the row size.
- 🟡 There is no image upload. Manual covers and avatars are image URLs (Unsplash defaults). An upload feature would need persistent file storage (e.g. Vercel Blob), which Vercel's filesystem is not.
- 🟠 Library has no in-app reader; Prisma `Book/ReadingProgress/Bookmark/Highlight` models are unused.
- 🟠 `src/app/manuals/[slug]/page.tsx` is ~2,600 lines — high regression risk; change surgically.
- 🟡 `npm run build` uses POSIX `export` — fails on Windows, including from Git Bash (npm uses `cmd.exe`). Use `npx next build`.
- 🟡 `scripts/check-chapter-independence.ts` fails on `hearth-manual part-0/chapter-1.ts` (hm-1-1: incomplete advantages/limitations) — pre-existing.
- 🟡 `scripts/check-registry.ts` fails on Node 24 (`ERR_IMPORT_ATTRIBUTE_MISSING`: JSON import needs `with { type: "json" }`) — pre-existing.
- 🟡 `src/app/manuals/[slug]/page.tsx` has 13 pre-existing lint errors (setState in effects, `any`, `Date.now` in render).
- 🟡 Level "Auto" on a builtin chapter whose file has an explicit level resets only the browser copy; the file value returns on reload until the chapter is saved to disk (dev only).
- 🟡 `package.json` has no `prisma.seed` entry, so `npx prisma db seed` cannot run; use `npx tsx prisma/seed.ts`.

## Stale documentation
- Resolved: the old duplicated `docs/*.md` files were moved to `docs/archive/` (superseded, history only).

## Dead code
- Removed in `refactor/manual-storage` (see Fixed). Git history keeps them.
- `public/guides/testing-types.html` is still linked from the Testing Types manual, so it stays.

## Fixed (branch `fix/session-and-seed-safety`, 2026-12-22)
- A session cookie whose user no longer exists kept its old role and permissions, and saving then failed with a server error. It now counts as signed out, with a message on the sign-in page.
- Signed-in-but-not-active sessions (rejected or pending) could bounce between `/login` and `/dashboard`; only active sessions skip the sign-in pages now.
- `prisma/seed.ts` could wipe any database it was pointed at and had a demo password in the code. It is now local-only, needs `SEED_CONFIRM=yes`, and takes the demo password from `SEED_DEMO_PASSWORD`.

## Changed (branch `feat/manual-visibility`, 2026-12-17)
- Manuals now live in the `Manual` table with **SHARED** (official) / **PRIVATE** (owner) visibility, owner and version. The database is the source of truth; the browser only caches it; stale saves are rejected (409) and failures show a toast.
- Learners can no longer change official manuals (before, any user with Edit could save personal edits of built-ins, and `/api/manuals/chapter` accepted any Edit user — it is admin-only now).
- Old saved data is migrated on first sign-in (and with the admin dry-run/run endpoint `/api/admin/manuals/migrate`) without deleting anything.

## Fixed (branch `refactor/manual-storage`, 2026-12-17)
- **New manuals disappeared:** opening `/manuals` ran a clean-up that emptied the user-manual list, deleted every non-builtin manual's edits, the category list, and all pins except builtin manuals. It now only removes data for manuals that no longer exist.
- Manual content (user manuals, edits, hidden manuals, categories) was raw browser localStorage shared by everyone on that browser and lost with it. It is now per user and saved to the account (`ManualContent`).
- The delete button on manual cards was never rendered (`onDelete`/`canDelete` were ignored). Cards now show a delete button for user manuals.
- Removed unused code: `src/lib/_unused/` (old Playwright dumps, Gutenberg texts), `src/app/manuals/archive/testing-levels.js`, Next.js starter SVGs in `public/`. One password field component (`PasswordInput`) instead of two; `requireSessionUser` imported from one place; manual slug helper defined once.
- 43 file headers pointed to non-existent `CODE-FOR-THIS*.md` maps; they now point to the folder's `page_details-code_routes.md`.

## Fixed (branch `fix/auth-hardening`, 2026-12-17)
- `POST /api/manuals/chapter` now requires `canEdit`.
- Hardcoded `NEXTAUTH_SECRET` fallback removed for production (`src/lib/authSecret.ts`); missing secret = sign-in disabled.
- Self-signup can no longer become admin (previously anyone registering `ADMIN_EMAIL` first became an active admin). `ADMIN_EMAIL` removed: one admin only.
- Roles added (`USER`/`EDITOR`/`MANAGER` presets); admin assigns them in `/admin`.
- AI endpoints now need `canUseAI`; room flags `aiCoach`, `lifeLab`, `notes` are enforced server-side (`src/lib/siteGate.ts`).
- Proxy no longer lets any path containing a dot skip the auth gate.
- Swagger UI at `/api-docs` (admin) documents every API.
- Demo-user fallback removed: all user-data APIs require an `ACTIVE` session and only touch that user's rows.
- `requireSessionUser()` now accepts only status `ACTIVE` (was "not PENDING/REJECTED").
- Highlights: a user can no longer overwrite another user's highlight by reusing its id.
- Certificates require 100 % trail completion; codes use `crypto.randomUUID()` and the current year.
- Signup: 8-char minimum (same as reset), email format check, lowercase storage, name capped at 80 chars.
- Sign-in by phone number added; account emails now cover signup, approval, access changes and password changes (previously only approval and reset code).
- Proxy returns JSON 401/403 for `/api/*` and also blocks non-admins from `/api/admin/*`.
- `/api/settings` reset no longer crashes when a user has no streak row.
- `DATABASE_URL` with a Windows absolute path (`file:C:/…`) was wrongly treated as relative (SQLITE_CANTOPEN); `databaseUrl.check.ts` now passes on Windows.
- Add New manual could silently overwrite an existing manual with the same title; now duplicate titles are rejected and slugs are de-duplicated.
- Saving a builtin chapter to disk dropped its `level` field; it is now kept.
- Reader: Cancel after "add chapter" now removes the unsaved chapter.

## Accepted risks (owner decisions)
- 🔴 The single admin account uses the well-known password `admin` by default. On Vercel the database resets on cold start, so a changed password does not survive — set `SEED_ADMIN_PASSWORD` in Vercel to avoid a guessable admin on the public site.
- 🟡 Pages of switched-off rooms still open by direct URL; their APIs refuse. Library, Break Room and Cookbook are client-only, so their flags only hide the menu entries.

## Phone sign-in and email limits
- **No SMS.** Phone numbers are only a sign-in identifier; reset codes always go to the account's email. Phone ownership is not verified, so a user can type any free number. Adding SMS needs a provider (e.g. Twilio/Sparrow SMS) — not built.
- **Email on Vercel needs `RESEND_API_KEY` and a verified `EMAIL_FROM` domain.** Without them no email is delivered and forgot-password returns 503 in production.
- The UI hint says "+977"; if `PHONE_DEFAULT_COUNTRY_CODE` is changed the hint text in `login/page.tsx` and `login/signup/page.tsx` must be updated too (the client parser always uses 977 because that env var isn't exposed to the browser).
