# Features and Workflows

All routes except `/login*` require sign-in (enforced in `src/proxy.ts`). Each folder has a `page_details-code_routes.md` with finer detail.

## Route table

| URL | Folder | Purpose | Main APIs |
|---|---|---|---|
| `/` | `src/app/page.tsx` | Marketing/home, featured Prisma trails, toolkits CTA | `/api/trails` |
| `/login` | `src/app/login/page.tsx` | One box for email **or phone** (or `admin`) + password; Google if configured; pending/rejected/reset notices | next-auth |
| `/login/signup` | `login/signup/` | Request account: name, email, optional phone, password + confirm with strength meter → "Request sent" screen | `POST /api/auth/register` |
| `/login/forgot-password` | `login/forgot-password/` | 3-step progress: email-or-phone → 6-digit code (to the account email, masked) → new password | `auth/forgot`, `auth/verify-code`, `auth/reset` |

All three share `src/app/login/AuthShell.tsx` (split layout: brand panel on desktop, form card; `Field`, `PasswordField`, `Notice`, Google button, strength meter).
| `/login/reset-password` | `login/reset-password/` | Legacy link-token page: redirects to `/login/forgot-password` | — |
| `/dashboard` | `dashboard/` | Hub: Prisma trail progress, streak, pins, daily quote, games/recipes teasers | `user/dashboard`, `progress/toggle`, `quote/daily` |
| `/manuals` | `manuals/page.tsx` | Manual catalog: search, categories, add manual, pin | `manuals/generate` (AI) |
| `/manuals/[slug]` | `manuals/[slug]/page.tsx` | Reader + TOC editor + block editor + export | `highlights`, `ai/quiz`, `chapters/*`, `manuals/chapter`, `me/prefs` |
| `/trails`, `/trails/[slug]` | `trails/` | Redirect → `/manuals`, `/manuals/[slug]` | — |
| `/library` | `library/` | Outbound book list with shelves; user book CRUD | localStorage (`user-books.ts`) |
| `/toolkits` | `toolkits/` | Cheat sheets from `_content/<id>/meta.ts` | — |
| `/life-simulator` | `life-simulator/` | Life Lab: AI scenario arenas, scored attempts, history | `life-lab` |
| `/notes` | `notes/` | Prisma notes + due highlight reviews | `notes`, `highlights?due=1` |
| `/tags` | `tags/` | Tag cloud over notes | `notes` |
| `/ai` | `ai/` | AI Coach modes + CV Maker | `ai/coach`, `ai/cv` |
| `/showcase-wall` | `showcase-wall/` | Personal portfolio (public/private) + featured GitHub repos | `showcase` |
| `/rest` | `rest/` | Break Room timer | — |
| `/rest/games` | `rest/games/` | Games shelf (built-in + user CRUD) | localStorage (`userCatalog.ts`) |
| `/rest/retro` | `rest/retro/` | Ambient sounds (Web Audio) + trivia | — |
| `/rest/cookbook` | `rest/cookbook/` | Recipes (built-in + user CRUD) | localStorage |
| `/profile` | `profile/` | Name, avatar, change password, stats, badges | `user/profile`, `auth/change-password` |
| `/settings` | `settings/` | Appearance, reading prefs, data; admins: rooms + categories | `me/prefs`, `admin/features` |
| `/admin` | `admin/` | Approvals, user table, roles, permissions, bulk actions, feature flags | `admin/users`, `admin/features` |
| `/api-docs` | `api-docs/` | Swagger UI for every API (admin only) | `openapi` |
| `/certificates/[id]` | `certificates/[id]/` | Printable trail certificate | `certificates/generate` |

Navigation: `src/components/layout/Navbar.tsx` — Manuals, Library, Life Lab, Notes, AI, Showcase Wall; Rest button → Break Room; avatar menu → Profile, Admin (admins), Settings, Sign out. Rooms are hidden by site feature flags.

## Key workflows

### Signup → approval → login
1. `/login/signup` → `POST /api/auth/register`: email validated and stored lowercase, password ≥ 8 chars (`passwordError`), name ≤ 80 chars; duplicate (any case) → 400.
2. **Every** signup is created `role=USER`, `status=PENDING`, no permissions. Optional phone is normalized by `normalizePhone()` (`src/lib/identity.ts`) to `+<country><number>` (default country `PHONE_DEFAULT_COUNTRY_CODE`, 977) and must be unique. Google first sign-in also creates a `PENDING` user. Both send a "signup received" email, and a heads-up to `ADMIN_NOTIFY_EMAIL` if set.
3. Admin approves in `/admin` → `PATCH /api/admin/users` sets `ACTIVE`/`REJECTED`, a role (`USER`/`EDITOR`/`MANAGER`) and/or individual permissions; `notifyUserStatus()` (`src/lib/mail.ts`) emails the user on approve/reject. A role/permission change on an already-active user sends an "access updated" email. Changes apply on the user's next request (JWT is refreshed from the DB each time); rejecting cuts off an active session.
4. Login: Credentials provider checks bcrypt hash and status. JWT carries role/status/permissions.

### Forgot password
`POST /api/auth/forgot` (rate limits in `src/lib/passwordReset.ts`: 60 s resend cooldown, max 5 sends/hour, codes and reset sessions expire after 15 min, max 5 verify attempts, new password ≥ 8 chars) stores a `PasswordResetToken(kind=code)` and emails a 6-digit code. Without `RESEND_API_KEY` locally, the code is logged and returned as `devCode`. → `POST /api/auth/verify-code` (attempts counted) issues a `kind=session` token → `POST /api/auth/reset` sets the new hash. `forgot`/`verify-code` accept an email **or phone** (`findUserByIdentifier`, `src/lib/identityDb.ts`); the code always goes to the account's email and the response carries the masked `sentTo`. Reset and change-password both send a "password changed" email.

### Sign-in identifiers
The credentials provider's `email` field takes an email, a phone number or the `admin` username; `findUserByIdentifier()` resolves it (`parseIdentifier()` decides which). Phone numbers are matched on the canonical form, so `98…`, `098…`, `+977 98…` and `00977-98…` are the same account.

### Account emails (`src/lib/mail.ts`)
| Event | Email | Function |
|---|---|---|
| Signup (form or Google) | "We received your Hearth signup" | `sendSignupReceived` |
| Signup (optional) | Heads-up to `ADMIN_NOTIFY_EMAIL` | `notifyAdminNewSignup` |
| Approved / rejected | "approved" / "not approved" | `notifyUserStatus` |
| Role/permissions changed (active user) | "Your access was updated" (lists permissions) | `notifyAccessChanged` |
| Forgot password | 6-digit code | `sendPasswordResetCode` |
| Password reset or changed | "Your password was changed" | `sendPasswordChanged` |

Every email has a text and branded HTML body. Without `RESEND_API_KEY` it is logged (`[hearth-mail]`) instead. Emails are fire-and-forget (`sendQuietly`) so a mail outage never fails signup/approval. The `admin` username is not a mailbox and is skipped.

### Reading a manual
- Catalog from `MANUALS` in `src/app/manuals/registry.ts` (built-in) + the `Manual` table (made in the app). `/manuals` has three shelves: **Learning Library** (SHARED/official: built-ins + admin-published), **My Manuals** (your PRIVATE manuals), **Learners' manuals** (admin only: other users' private manuals). Cards and the reader show an **Official** / **Private** badge.
- Reader tabs: **Full Content / Summary / Quiz & Activities**. Full Content renders `blocks[]`; if absent, `##` headings in `contentMarkdown` become blocks (`###` stay nested); pipe tables render as HTML tables; else legacy insight fields (`why`, `when`, `practical`, …).
- Edits to a manual (title, tags, cover, chapters) are saved in its `Manual` row (built-in: the official-edits row, admin only; app-made: `data.customData`); reading progress stays browser-only (`hearth_manual_<…>`). Builtin catalogs have a `*_TOC_VERSION` constant — bump it when the catalog changes so stale edits are dropped.

### Manual visibility, ownership and saving
| Who | Learning Library (SHARED) | Own private manuals | Others' private manuals |
|---|---|---|---|
| Admin | create, edit, delete (built-ins: edit only) | create, edit, delete | view, edit, delete |
| Learner | read only | create (needs **Create**), edit (**Edit**), delete (**Delete**) — permissions the admin assigns | invisible (API answers 404) |

Chapters are stored inside their manual, so they always follow these rules. Owner and visibility come from the session/row, never from the request body. Rules: `src/lib/manualAccess.ts` (checked in `/api/manuals*`, mirrored in the UI).

| Step | Where |
|---|---|
| Sign-in: `Providers` → `syncManualContent()` loads preferences, then `GET /api/manuals?scope=all` (server also migrates that user's old ManualContent manuals once), then uploads old browser-only manuals (`hearth_user_manuals_v1`) as PRIVATE | `src/components/Providers.tsx`, `features/local-storage.ts` |
| Pages read the browser cache (`hearth_manuals_db_v2::<userId>`) synchronously | `getUserManuals`, `readManualEdits`, `manualAccessFor` |
| New manual: `createManual(manual, visibility)` → `POST /api/manuals` (slug may change if taken) | `features/catalog.tsx` |
| Edits: `saveUserManual` / `writeManualEdits` update the cache and queue `PUT /api/manuals/<slug>` with `baseVersion` (600 ms debounce, flushed on tab close, retried with back-off when offline) | `local-storage.ts` |
| Stale save → 409: the server copy replaces the cache and a toast says to reload; permission errors and failed saves also show a toast | `local-storage.ts` |
| Delete: `deleteUserManual` → `DELETE /api/manuals/<slug>`; put back with a toast if the server refuses | `local-storage.ts` |
| Hidden manuals + category list: `writeManualData` → `/api/manuals/content` | `local-storage.ts`, `categorization.tsx` |

`purgeRemovedManualCatalog()` only unpins manuals that no longer exist and un-hides built-ins; it never deletes manual content.
- Highlights: dual-written to localStorage and `ManualHighlight` via `/api/highlights` (a user can only create/update/delete their own ids); "review later" items surface on `/notes`.
- Quiz: `POST /api/ai/quiz` (falls back with `fallback:true` when AI unavailable).
- Export: PDF / DOCX / Print (`features/export.tsx`).

### Chapter levels (Beginner / Intermediate / Advanced / Pro)
- `ChapterRecord.level` is optional (free string for legacy values; `normalizeLevel()` maps "Mid"→intermediate, "expert"→pro).
- No level → derived from TOC position: `floor(index*4/total)` → beginner/intermediate/advanced/pro. Sub-chapters inherit their parent. Derived levels are computed at render, never saved.
- Reader sidebar: level chips (All + 4, with counts) above the TOC search filter the TOC; Prev/Next stay within the chosen level; badges on TOC rows and the chapter header.
- `/manuals` catalog: Level chips hide manuals with no chapters at that level; cards link to `?level=…`.
- Editors set a chapter's level in the chapter editor ("Auto" or a level); saved via the normal path (localStorage; builtins also via `/api/manuals/chapter`).

### Add New manual (`/manuals`, needs `canCreate`)
Form: Name (required, ≤ 80), Description, Category (default Foundations), Tags, Cover URL (http/https, else default). Inline errors + focus on first error; duplicate title → error with "Open it" link; colliding slugs get `-2`, `-3`…; Enter submits, Escape closes; button disabled while creating; success toast then opens in edit mode. Logic: `features/addManual.ts`.

### Editing a manual (permission-gated in UI via `useAuthz`)
- Pencil on chapter header/catalog card → markdown toolbar editor (Summary, Full Content).
- Block editor: Add Block (filtered by manual `allowedBlockTypes`), Add Row (1/2/3 columns), drag via @dnd-kit; incomplete blocks save as drafts.
- TOC edit: move, merge, delete chapters; delete whole manual.
- For builtin slugs, saves call `POST /api/manuals/chapter` (requires `canEdit`) which **writes `src/app/manuals/types/<slug>/part-N/chapter-M.ts` on disk** (dev-only in practice; Vercel FS is read-only). Other edits stay in localStorage.
- AI manual generation: `POST /api/manuals/generate` requires `canUseAI` + `OPENAI_API_KEY`.

### Prisma trails, streaks, badges
`/dashboard` checkbox → `POST /api/progress/toggle` creates/deletes `Progress`; on a new calendar day `bumpStreakIfNewDay()` increments `Streak`; first completion awards `first_chapter` badge (`src/lib/trailProgressActions.ts`). Reading manuals does **not** affect streaks.

### Certificates
`/certificates/[id]` → `POST /api/certificates/generate` with `{ trailId }`. User comes from the session. Returns the existing `TrailCertificate`, or — only if the user has completed **every** chapter of that trail — creates one with code `HEARTH-CERT-<year>-<8 hex>` (crypto random). Otherwise 403.

### Room flags and AI permission (server-enforced)
| API | Needs |
|---|---|
| `ai/coach`, `ai/cv` | `canUseAI` + room `aiCoach` on |
| `ai/quiz` | without `canUseAI` or with `aiCoach` off → offline practice quiz (`fallback:true`), never an error |
| `life-lab` POST | `canUseAI` + room `lifeLab` on |
| `notes` POST | room `notes` on |
Admins bypass room flags (to test before switching on). Pages for switched-off rooms still open by URL; their APIs refuse.

### Life Lab
Arenas: `interview, bughunt, founder, crisis, negotiation, refactor` (`life-simulator/_content/<arena>/meta.ts`, prompts in `arenaPrompts.ts`, UI `_ui/ArenaStudio.tsx`). `/api/life-lab`: generate scenario, evaluate answer → scores + XP stored in `LifeLabAttempt`, GET history. Returns 503 if AI not configured.

### AI Coach / CV
`/ai` → `POST /api/ai/coach` (mode) / `POST /api/ai/cv` (template). Uses `openAIChat()`; responds with `usedAI:false` when no key. Switching mode clears prior result.

### Showcase wall
Featured repos: `showcase-wall/_content/_registry.ts`. User items: `ShowcaseItem` via `/api/showcase` (GET/POST/PATCH/DELETE, session required), `visibility` public/private, `links` JSON, `sortOrder`.

### Notes & tags
`/api/notes` GET/POST/DELETE on `Note` (optional `trailId`, `tags` string default `general`); may award badges.

### Settings, prefs, feature flags
- Theme/accent/font size: `ThemeContext` (localStorage) + account prefs `User.prefs` via `/api/me/prefs`.
- Site-wide flags (`SiteConfig.features`): `watchDesk, library, lifeLab, notes, aiCoach, breakRoom, cookbook, onboarding, analytics, chapterStudio` — admin-only `POST /api/admin/features`. `watchDesk`, `onboarding`, `analytics` and `chapterStudio` have no reference outside `src/lib/prefs.ts`, so toggling them likely does nothing yet.

### Admin
`/admin` → `GET/PATCH /api/admin/users`: list users with activity, approve/reject, assign role (`USER`/`EDITOR`/`MANAGER`; `ADMIN` is refused), toggle permissions, bulk ops. The single `admin` account cannot be rejected, disabled, re-roled or downgraded (`patchOne` in `admin/users/route.ts`). The user panel in `/admin` has a Role dropdown and permission chips.

## Adding / changing content catalogs

| Catalog | Where | How |
|---|---|---|
| Manual chapter | `manuals/types/<slug>/part-N/chapter-M.ts` | Edit inline; after add/remove run `node scripts/generate-chapter-index.mjs` |
| Cypress/JMeter/SQL-QA catalog | `scripts/<x>-manual-data/pNN.json` | `node scripts/rebuild-<x>-manual.mjs`, regen index, bump `*_TOC_VERSION` |
| New manual | `manuals/registry.ts` + `types/<slug>/{meta.json,toc.ts,part-0/chapter-1.ts}` | See `docs/adding-content.md` |
| Library book | `library/_content/_registry.ts` | Add object; `status` optional |
| Toolkit | `toolkits/_content/<id>/meta.ts` + `_registry.ts` import | |
| Life Lab arena | `life-simulator/_content/<arena>/meta.ts` + `_registry.ts` (page switches on id) | |
| Games / recipes | `rest/games/_content.ts`, `rest/cookbook/_content.ts` (typed arrays) | |
| Archive item | set `status: "archived"` in its registry (folder stays; direct URLs keep working) | |
| Soft-delete | remove the registry object **and** its static import, then move the folder to `_content/_archive/` (a leftover import breaks the build) | Restore = move back + re-add object/import |
