# Manuals — routes, files, and what to edit

## Routes

| URL | Main file |
|---|---|
| `/manuals` | `page.tsx` |
| `/manuals/[slug]` | `[slug]/page.tsx` |

## Folder layout

```
manuals/
├── page_details-code_routes.md   ← this file
├── page.tsx                      ← catalog grid
├── [slug]/page.tsx               ← reader + edit mode
├── types.ts                      ← ManualItem, ManualChapter, ChapterRecord
├── registry.ts                   ← builtin catalog + path helpers (genres, stripLeadingNumber, …)
├── features/
│   ├── reader.tsx                ← pathwise loader, TOC reader, ToolSwitcher, part helpers
│   ├── catalog.tsx               ← ManualCard, AddManualControl, KebabMenu, RecentlyViewed
│   ├── categorization.tsx        ← categories, tags, CategoryManager, TagInput
│   ├── export.tsx                ← PDF/DOCX export + ManualExportMenu
│   ├── highlights.tsx            ← highlight store + Highlightable UI
│   ├── mdTables.ts               ← GFM pipe-table parse (reader + export)
│   ├── blocks/                   ← BlockShell + registry + ColumnsEditor + per-row layout + dnd
│   ├── local-storage.ts          ← manual store: browser cache of the Manual table (/api/manuals, versioned saves; rules in src/lib/manualAccess.ts)
│   └── edit/
│       ├── ChapterContentEditor.tsx  ← field editor + in-session undo
│       ├── LessonContentEditor.tsx   ← markdown toolbar (Add) vs typing (Edit)
│       ├── lessonFormat.ts
│       ├── editHistory.ts            ← undo stack (in-memory, per edit session)
│       └── chapterDisk.ts            ← manualChapterToRecord + saveChapterToDisk
├── types/
│   ├── testing-types/
│   │   ├── toc.ts                    ← 15-part TOC + part/reorder helpers
│   │   ├── meta.json
│   │   ├── chapters-manifest.ts      ← auto-generated paths + chapter imports
│   │   ├── TestingTypesManual.tsx    ← slug helpers, iframe guide, interactive manual
│   │   └── part-N/chapter-M.ts       ← one self-contained module per chapter
│   ├── playwright/                   ← same pattern (64 chapters)
│   │   ├── toc.ts
│   │   ├── roadmapData.ts
│   │   ├── chapters-manifest.ts
│   │   └── part-N/chapter-M.ts
│   ├── cypress/                      ← same pattern (108 chapters, Parts 0–14 + Appendices)
│   │   ├── toc.ts                    ← CYPRESS_TOC_VERSION — bump when catalog changes
│   │   ├── chapters-manifest.ts
│   │   └── part-N/chapter-M.ts       ← rebuild from scripts/cypress-manual-data via rebuild-cypress-manual.mjs
│   ├── jmeter/                       ← same pattern (43 chapters, Parts 0–11 + Appendices)
│   │   ├── toc.ts                    ← JMETER_TOC_VERSION — bump when catalog changes
│   │   ├── chapters-manifest.ts
│   │   └── part-N/chapter-M.ts       ← rebuild from scripts/jmeter-manual-data via rebuild-jmeter-manual.mjs
│   └── sql-qa/                       ← same pattern (69 chapters, Parts 0–12 + Appendices A–F)
│       ├── toc.ts                    ← SQL_QA_TOC_VERSION — bump when catalog changes
│       ├── chapters-manifest.ts
│       └── part-N/chapter-M.ts       ← rebuild from scripts/sql-qa-manual-data via rebuild-sql-qa-manual.mjs
```

## What to edit for X

| What you want to change | Open this file |
|---|---|
| Catalog grid (search, categories, cards) | `page.tsx` |
| Reader after clicking a manual | `[slug]/page.tsx` |
| Tool tabs inside a chapter (JUnit/PyTest/Jest) | `features/reader.tsx` (`ToolSwitcher`) — data in chapter `tools[]` |
| Inline chapter editor (write/preview toolbar) | `features/edit/LessonContentEditor.tsx` |
| Chapter field editor shell + undo | `features/edit/ChapterContentEditor.tsx` |
| Content blocks (shell, registry, columns, per-row layout, dnd) | `features/blocks/` — unset `blocks` uses `##` topics as cards; `###` stays nested; pipe tables render as HTML tables |
| Part / chapter numbers | `registry.ts` `parseLeadingChapterNo`; `testing-types/toc.ts` `displayPartTitle` / `partDisplayNumber` (Part 0 stays 0) |
| Testing Types chapter **content** | `types/testing-types/part-N/chapter-M.ts` |
| Testing Types TOC order / nesting | `types/testing-types/toc.ts` |
| Playwright chapter **content** | `types/playwright/part-N/chapter-M.ts` |
| Playwright TOC | `types/playwright/toc.ts` |
| Cypress chapter **content** | `types/cypress/part-N/chapter-M.ts` |
| Cypress TOC | `types/cypress/toc.ts` (bump `CYPRESS_TOC_VERSION`) |
| Rebuild Cypress catalog from JSON | `scripts/cypress-manual-data/pNN.json` then `node scripts/rebuild-cypress-manual.mjs` |
| JMeter chapter **content** | `types/jmeter/part-N/chapter-M.ts` |
| JMeter TOC | `types/jmeter/toc.ts` (bump `JMETER_TOC_VERSION`) |
| Rebuild JMeter catalog from JSON | `scripts/jmeter-manual-data/pNN.json` then `node scripts/rebuild-jmeter-manual.mjs` |
| SQL for QA chapter **content** | `types/sql-qa/part-N/chapter-M.ts` |
| SQL for QA TOC | `types/sql-qa/toc.ts` (bump `SQL_QA_TOC_VERSION`) |
| Rebuild SQL for QA catalog from JSON | `scripts/sql-qa-manual-data/pNN.json` then `node scripts/rebuild-sql-qa-manual.mjs` |
| Regenerate chapter index after adding files | `node scripts/generate-chapter-index.mjs` |
| Registry (hide/feature/pin/order) | `registry.ts` |
| User / AI manuals (`localStorage`) | `features/local-storage.ts` — `hearth_hidden_manual_slugs` never hides `KEPT_BUILTIN_SLUGS` (playwright, testing-types, cypress, hearth-manual, jmeter, sql-qa) |
| Add blank manual (`+` on `/manuals` and `/library`) | `features/catalog.tsx` |
| AI notes → manual formatting | `/api/manuals/generate` |
| Playwright roadmap download | `playwright/roadmapData.ts` |
| TOC part helpers | `testing-types/toc.ts` and `playwright/toc.ts` (re-exported via `features/reader.tsx`) |
| Export PDF/DOCX | `features/export.tsx` |
| Highlights | `features/highlights.tsx` + `/api/highlights` |
| Top nav (every page) | `src/components/layout/Navbar.tsx` |

## Chapter editor: save, rebuild, undo

| Topic | Detail |
|---|---|
| **Disk write target** | `types/<slug>/part-N/chapter-M.ts` — resolved via `chapters-manifest.ts` → `ManualChapter.sourceFile` |
| **API** | `POST /api/manuals/chapter` with `{ slug, sourceFile, chapter }` — writes only that `.ts` file; never touches siblings or `toc.ts` |
| **When save runs** | Debounced chapter edit in `[slug]/page.tsx` → `commitPending()` → `saveChapterToDisk()` for builtin slugs (`testing-types`, `playwright`) |
| **Rebuild needed?** | No MD compile step. After adding new chapter files, run `node scripts/generate-chapter-index.mjs` to refresh `chapters-manifest.ts` |
| **Undo state** | `features/edit/editHistory.ts` — in-memory stack inside `ChapterContentEditor` (max 50 steps). Block add/delete/duplicate/reorder/layout use kind `"add"`; typing uses `"edit"`. Toolbar inserts in `LessonContentEditor` use `onAdd`. Lost on reload. Page-level TOC undo remains separate in `[slug]/page.tsx`. |

## New manual convention

Every disk-backed manual uses **one folder**, **one `toc.ts`** (ordering + part helpers), and **one `.ts` per chapter**:

```
types/<slug>/
├── toc.ts
├── meta.json
├── chapters-manifest.ts   ← generated (chapterPaths + chapters[])
├── part-0/chapter-1.ts    ← export const chapter = { … } as ChapterRecord
└── part-0/chapter-2.ts
```

Register in `registry.ts`. No `compiled.body.ts`, no overlay layer, no per-chapter `.check.ts` files.
