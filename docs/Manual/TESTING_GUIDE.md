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
node --experimental-strip-types src/lib/identity.check.ts
node --experimental-strip-types src/lib/manualContent.check.ts
node --experimental-strip-types src/app/manuals/features/levels.check.ts
node --experimental-strip-types src/app/manuals/features/addManual.check.ts
npm run build                                      # final gate (also pushes schema)
```
`*.check.ts` files are assertion scripts: exit non-zero on failure. Add a sibling `<module>.check.ts` when you add pure logic to `src/lib`.

## End-to-end API smoke test
With the dev server running on a throwaway DB, a curl script exercises signup, approval, roles, permissions, room flags, data isolation and admin-only routes (96 checks, incl. phone sign-in, forgot-by-phone, manual preferences, and shared/private manual permissions: admin publishes, learners read-only, private isolation, ownership can't be changed by payload, stale saves 409, duplicate chapter ids 400). See "Smoke test" below.

## Test accounts
- The single **admin** account (`admin` / `admin`, or `SEED_ADMIN_PASSWORD`) is created automatically on first sign-in/sign-up attempt, even on an empty DB. The seed (`SEED_CONFIRM=yes npx tsx prisma/seed.ts`, destructive, local databases only) also adds a demo learner `demo@hearth.study` (can sign in only if `SEED_DEMO_PASSWORD` was set when seeding).
- For permission testing create a normal user via `/login/signup` (lands `PENDING`), approve it in `/admin`, then toggle individual permissions.
- Without `RESEND_API_KEY` locally, forgot-password returns `devCode` in the response so the flow is testable. Reset limits: 60 s resend cooldown, 5 sends/hour, 5 verify attempts, 15 min expiry.

## Manual verification checklist
| Area | Steps |
|---|---|
| Auth gate | Signed out → any page redirects to `/login?callbackUrl=…`; `/admin` as USER → `/dashboard?unauthorized=1` |
| Signup | New user → pending screen; approve in admin → can log in. Password < 8 chars or bad email → error. Signing up as `admin` → refused. Sign up with a phone → sign in with `98…` and `+977-98…`; duplicate phone refused; forgot-password by phone shows a masked email |
| Isolation | As user A create note/highlight/showcase item; as user B confirm they are invisible and B cannot delete/overwrite them by id |
| API gate | Signed out, `fetch("/api/notes")` → JSON 401; pending user → 403; non-admin `/api/admin/users` → 403 |
| Permissions | User without `canEdit` → `POST /api/manuals/chapter` returns 403 |
| Certificates | Incomplete trail → 403; after all chapters → certificate issued |
| Reset | Forgot → code → verify → new password → log in |
| Manuals | Each of 6 builtins opens; tabs render; tables render; export PDF/DOCX/Print |
| Levels | Reader level chips filter the TOC; Prev/Next stay in the level; `/manuals` Level chips hide manuals without that level; choice remembered per user |
| Add New | Empty name → inline error; duplicate title → error with "Open it"; Enter submits, Escape closes; button disables while creating; hidden without `canCreate` |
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

## Smoke test (scripted)
```bash
# terminal 1 — throwaway database, never your dev.db
export DATABASE_URL="file:./smoke.db"; npx prisma db push --skip-generate; npx next dev -p 3123
# terminal 2
B=http://localhost:3123 bash scripts/smoke-auth.sh
```
`scripts/smoke-auth.sh` prints PASS/FAIL per check and a total. Then the migration check (seeds old-format rows straight into the same throwaway DB, so it needs `DATABASE_URL` set):
```bash
DATABASE_URL="file:./smoke.db" bash scripts/check-manual-migration.sh   # 17 checks
DATABASE_URL="file:./smoke.db" bash scripts/check-missing-user.sh       # 11 checks: cookie of a deleted user is signed out
```
Delete `prisma/smoke.db` afterwards (gitignored).

### Manual visibility and persistence (browser check)
1. As `admin`: **Learning Library → New official manual**, add a tag. 2. As a learner (Editor/Manager): the manual shows **Official · read-only**, no edit/delete buttons, `?edit=1` does nothing. 3. Learner: **My Manuals → New private manual**, add a tag, clear localStorage, reload — still there (**Private · yours**). 4. A second learner: the private manual is not listed and its URL says "Manual not found". 5. Admin: **Learners' manuals** shows it with the owner's name. 6. Learner deletes it with the bin — gone after reload. 7. Change the manual from another tab/API, then edit in the first tab → toast "Not saved — newer version found", database keeps the newer copy. `GET /api/manuals` shows what the account sees.
