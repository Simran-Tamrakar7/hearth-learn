# Known Issues and Limitations

Severity: 🔴 security/data · 🟠 functional · 🟡 docs/cleanup. Found by code reading on 2026-12-17; none fixed in this documentation pass.

## Security / data
- 🔴 **`POST /api/manuals/chapter` has no auth/permission check** in the handler and writes TypeScript files under `src/app/manuals/types/<slug>/`. Proxy requires a JWT, but any signed-in user (even without `canEdit`) could overwrite chapter source in a writable environment. Path is regex-validated and escape-checked. Fix: add `requirePermission("canEdit")`.
- 🔴 **Hardcoded fallback `NEXTAUTH_SECRET`** in `src/proxy.ts` (and auth). If env is unset, JWTs are signed with a public value. Always set `NEXTAUTH_SECRET` in every environment.
- 🔴 **Production DB is ephemeral**: SQLite copied to `/tmp` on Vercel — users, notes, approvals are per-instance and lost on cold start/redeploy.
- 🟠 **Demo-user fallback** (`resolveActorUserId`) on mutating routes (`notes`, `progress/toggle`, `certificates/generate`, `chapters/*`, `settings`): without a session, writes go to the shared demo account. Mitigated by proxy JWT requirement; still fragile.
- 🟠 `certificates/generate` issues a certificate for any trail without checking completion; uses `Math.random()` codes and a hardcoded `2026` in the code format.
- 🟠 Inconsistent password rules: signup accepts 4 characters (`auth/register`) but reset requires 8 (`MIN_PASSWORD_LENGTH` in `passwordReset.ts`).

## Functional
- 🟠 Unauthenticated `/api/*` calls are redirected to `/login` (HTML) by `src/proxy.ts` instead of returning JSON 401, so client `fetch` gets a confusing response.
- 🟡 Site flags `watchDesk`, `onboarding`, `analytics`, `chapterStudio` are defined but not consumed anywhere.
- 🟠 Prisma trail slugs don't match manual slugs; `/trails/[slug]` redirects to `/manuals/[slug]` → trail links from dashboard can 404.
- 🟠 `/api/settings` exists but the `/settings` page doesn't call it (settings use ThemeContext + `/api/me/prefs`).
- 🟠 Manual reading progress is localStorage-only: not synced across devices, doesn't count for streaks.
- 🟠 In-app chapter edits for builtins only persist where the filesystem is writable (local dev).
- 🟠 Library has no in-app reader; Prisma `Book/ReadingProgress/Bookmark/Highlight` models are unused.
- 🟠 `src/app/manuals/[slug]/page.tsx` is ~2,600 lines — high regression risk; change surgically.
- 🟡 `npm run build` uses POSIX `export` — fails in Windows cmd/PowerShell.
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
