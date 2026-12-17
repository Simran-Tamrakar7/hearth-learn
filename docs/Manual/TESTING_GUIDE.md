# Testing Guide

There is **no automated test runner** (no Jest/Vitest/Playwright in `package.json`, no `npm test`). Verification = lint + type-check/build + standalone check scripts + manual browser checks.

## Automated checks
```bash
npm run lint
npx tsc --noEmit                                   # type-check (⚠️ Unverified as a documented step, but tsconfig exists)
node --experimental-strip-types scripts/check-registry.ts
npx tsx scripts/check-chapter-independence.ts      # chapter files import only ChapterRecord type
npx tsx scripts/check-chapter-blocks.ts            # block catalog integrity
npx tsx scripts/check-insight-boxes.ts
node --experimental-strip-types scripts/check-library.ts
node --experimental-strip-types scripts/check-pathwise-manuals.ts
node --experimental-strip-types src/app/manuals/features/edit/lessonFormat.check.ts
node --experimental-strip-types src/lib/databaseUrl.check.ts
node --experimental-strip-types src/lib/passwordReset.check.ts
node --experimental-strip-types src/lib/permissions.check.ts
node --experimental-strip-types src/lib/prefs.check.ts
node --experimental-strip-types src/lib/trailProgress.check.ts
node --experimental-strip-types src/lib/authSecret.check.ts
npm run build                                      # final gate (also pushes schema)
```
`*.check.ts` files are assertion scripts: exit non-zero on failure. Add a sibling `<module>.check.ts` when you add pure logic to `src/lib`.
Note: `docs/local-dev.md` lists `src/app/manuals/_lib/*.check.ts` — that folder no longer exists.

## Test accounts
- Seed (`npx tsx prisma/seed.ts`) creates a protected **admin** account (email `admin`) and a **demo** user `demo@hearth.study`. Passwords are defined in `prisma/seed.ts` — read them there; do not paste them into docs, commits or chat.
- For permission testing create a normal user via `/login/signup` (lands `PENDING`), approve it in `/admin`, then toggle individual permissions.
- Set `ADMIN_EMAIL` to auto-promote a chosen email.
- Without `RESEND_API_KEY` locally, forgot-password returns `devCode` in the response so the flow is testable. Reset limits: 60 s resend cooldown, 5 sends/hour, 5 verify attempts, 15 min expiry.

## Manual verification checklist
| Area | Steps |
|---|---|
| Auth gate | Signed out → any page redirects to `/login?callbackUrl=…`; `/admin` as USER → `/dashboard?unauthorized=1` |
| Signup | New user → pending screen; approve in admin → can log in. Password < 8 chars or bad email → error. Signing up with `ADMIN_EMAIL` → still pending |
| Isolation | As user A create note/highlight/showcase item; as user B confirm they are invisible and B cannot delete/overwrite them by id |
| API gate | Signed out, `fetch("/api/notes")` → JSON 401; pending user → 403; non-admin `/api/admin/users` → 403 |
| Permissions | User without `canEdit` → `POST /api/manuals/chapter` returns 403 |
| Certificates | Incomplete trail → 403; after all chapters → certificate issued |
| Reset | Forgot → code → verify → new password → log in |
| Manuals | Each of 6 builtins opens; tabs render; tables render; export PDF/DOCX/Print |
| Editing | With `canEdit`: edit chapter, add block/row, drag; without: controls hidden |
| Highlights | Highlight text, mark review-later, see it on `/notes` |
| Dashboard | Toggle trail chapter; streak increments only on a new day |
| AI | With key: coach/CV/quiz/Life Lab respond; without: graceful fallback/503 |
| Showcase | Create/edit/delete item; public vs private |
| Feature flags | Disable a room in admin → hidden from navbar |
| Break Room | Add/edit/delete user game and recipe; retro volume |

## After changes
- Manual content changed → run chapter-independence + chapter-blocks checks; regen index if files added/removed.
- Schema changed → `prisma db push`, re-seed locally, exercise affected routes.
- Update `docs/Manual/` for any behavioural change.
