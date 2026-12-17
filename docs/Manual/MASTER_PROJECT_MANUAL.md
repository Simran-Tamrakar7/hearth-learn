# Hearth Learn — Master Project Manual

> Central reference for humans and AI assistants. Verified against `main` @ `d3fb2d2` (2026-12-17).
> Items marked **⚠️ Unverified** were inferred, not executed or traced end-to-end.

## 1. What Hearth is

Hearth ("the study cabin") is a self-study web app: long-form **manuals** (Playwright, Cypress, JMeter, SQL for QA, Testing Types, and the in-app Hearth repo manual), a book **library**, AI tools (coach, CV maker, chapter quizzes, Life Lab scenarios), notes and highlights, a portfolio **showcase wall**, a **Break Room** (timer, games, retro, cookbook), and an admin area with signup approval and granular permissions.

Production: `https://hearth-learn.vercel.app` (Vercel). Package name: `hearth-app`.

## 2. Stack at a glance

| Layer | Tech |
|---|---|
| Framework | Next.js **16.3** App Router (has breaking changes vs older Next — see `AGENTS.md`), React 19.2 |
| Styling | Tailwind CSS 4, framer-motion, lucide-react icons |
| Auth | next-auth v4 (JWT sessions; Credentials + optional Google) |
| DB | Prisma 5 + **SQLite** (`file:./dev.db`; on Vercel `/tmp/hearth.db`) |
| AI | OpenAI Chat Completions, model `gpt-4o-mini` (`src/lib/openai.ts`) |
| Email | Resend (`src/lib/mail.ts`) |
| Export | `html2pdf.js`, `docx`, `file-saver` |
| Drag/drop | `@dnd-kit` (manual block editor) |

## 3. Three data stores (critical mental model)

1. **TypeScript content files** — manuals, library books, toolkits, Life Lab arenas, games, recipes, featured showcase. Edited by hand; registries are explicit arrays.
2. **Prisma/SQLite** — users, roles/permissions, notes, Prisma *trails* & progress, streaks, badges, showcase items, certificates, manual highlights, Life Lab attempts, site feature flags, password-reset tokens.
3. **Browser localStorage** — manual reading progress, TOC/custom edits, user-created manuals, pins, theme, hidden items.

"Trails" in the URL are **manuals** (`/trails/*` redirects to `/manuals/*`). Prisma `Trail` rows are a separate catalog used only by dashboard/APIs.

## 4. Manual index

| File | Read when you need… |
|---|---|
| [USER_MANUAL.md](./USER_MANUAL.md) | End-user guide: accounts, every room, admin approvals and permissions |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Folder map, components, auth gate, data flow |
| [FEATURES_AND_WORKFLOWS.md](./FEATURES_AND_WORKFLOWS.md) | Every route/page, what it does, which files control it |
| [DATABASE_AND_API.md](./DATABASE_AND_API.md) | Prisma models, relations, every `/api/*` route |
| [SETUP_AND_DEPLOYMENT.md](./SETUP_AND_DEPLOYMENT.md) | Install, env vars, run, build, deploy, troubleshooting |
| [TESTING_GUIDE.md](./TESTING_GUIDE.md) | Check scripts, manual verification, test accounts |
| [KNOWN_ISSUES.md](./KNOWN_ISSUES.md) | Bugs, limitations, stale docs, dead code |
| [AI_INSTRUCTIONS.md](./AI_INSTRUCTIONS.md) | Rules + recipes for AI coding assistants |

## 5. "I want to…" → first file

| Task | Open first |
|---|---|
| Change a page | `src/app/<url>/page.tsx` + its `page_details-code_routes.md` |
| Edit manual chapter text | `src/app/manuals/types/<slug>/part-N/chapter-M.ts` |
| Add/hide a manual | `src/app/manuals/registry.ts` (`MANUALS`, `KEPT_BUILTIN_SLUGS`) |
| Manual reader UI | `src/app/manuals/[slug]/page.tsx` (2.6k lines), `features/reader.tsx` |
| Content blocks | `src/app/manuals/features/blocks/*` |
| Auth / login | `src/lib/auth.ts`, `src/proxy.ts`, `src/app/login/*` |
| Roles / permissions | `src/lib/permissions.ts`, `src/lib/roles.ts`, `src/lib/useAuthz.ts` |
| DB schema | `prisma/schema.prisma`, `prisma/seed.ts` |
| API route | `src/app/api/<path>/route.ts` |
| Site feature flags / user prefs | `src/lib/prefs.ts`, `/api/me/prefs`, `/api/admin/features` |
| Theme | `src/context/ThemeContext.tsx` |
| Navbar | `src/components/layout/Navbar.tsx` |
| Streaks / badges | `src/lib/trailProgressActions.ts`, `/api/progress/toggle` |
| AI calls | `src/lib/openai.ts`, `src/app/api/ai/*`, `src/app/api/life-lab` |

## 6. Pre-existing docs (still useful, partly stale)

`docs/README.md`, `docs/architecture.md`, `docs/content-model.md`, `docs/where-to-edit.md`, `docs/feature-status.md`, `docs/local-dev.md`, `docs/page-reference.md`, `docs/adding-content.md`, `docs/archiving-deleting.md`, `docs/audit-findings.md` (historical). Every route folder has a `page_details-code_routes.md` map. Stale points are listed in [KNOWN_ISSUES.md](./KNOWN_ISSUES.md). This `docs/Manual/` folder supersedes them where they conflict.

## 7. Maintenance rule

Every change must update `docs/Manual/` in the same commit/PR:
- Developer-facing change (routes, models, env vars, permissions, content pipeline, scripts) → the matching technical file.
- Anything a user sees or can do → `USER_MANUAL.md`.
- Bug fixed or found → `KNOWN_ISSUES.md`.
State **why** it changed. A PR that changes behaviour without a docs update is incomplete.
