<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Hearth Learn — AI assistant entry point

The project knowledge base is **`docs/Manual/`**. Read it before inspecting code:

1. `docs/Manual/MASTER_PROJECT_MANUAL.md` — overview + "I want to…" → file table
   (end-user guide: `docs/Manual/USER_MANUAL.md` → regenerate `USER_MANUAL.html` with `npm run docs:user-manual`)
2. `docs/Manual/AI_INSTRUCTIONS.md` — rules, conventions, recipes
3. Then only the topic you need: `ARCHITECTURE.md`, `FEATURES_AND_WORKFLOWS.md`, `DATABASE_AND_API.md`, `SETUP_AND_DEPLOYMENT.md`, `TESTING_GUIDE.md`, `KNOWN_ISSUES.md`

Key rules: Next.js 16 (auth gate in `src/proxy.ts`); never rename manual slugs/chapter ids/localStorage keys; chapter files import only the `ChapterRecord` type; no secrets in commits; every change must update `docs/Manual/` in the same commit (technical files + `USER_MANUAL.md` for user-visible changes + `KNOWN_ISSUES.md`); all API data is scoped to the signed-in ACTIVE user — no demo fallback; one admin only (`admin`); API changes must update `src/lib/openapi.ts` (Swagger at `/api-docs`).
