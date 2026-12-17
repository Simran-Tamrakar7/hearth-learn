/* Chapter difficulty levels (beginner → pro). Pure helpers — no React, no storage.
 * A chapter's explicit `level` wins; otherwise the level is derived from its position
 * in the manual's TOC order (four equal quarters). Sub-chapters without a level inherit
 * their parent's level so a filter never splits a parent from its children.
 * Assertions: levels.check.ts (node --experimental-strip-types). */

export const CHAPTER_LEVELS = ["beginner", "intermediate", "advanced", "pro"] as const;
export type ChapterLevel = (typeof CHAPTER_LEVELS)[number];
export type LevelFilter = "all" | ChapterLevel;

export const LEVEL_LABELS: Record<ChapterLevel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  pro: "Pro",
};

/** Tailwind classes for the small level badge. */
export const LEVEL_BADGE_CLASS: Record<ChapterLevel, string> = {
  beginner: "bg-emerald-50 text-emerald-800 border-emerald-200",
  intermediate: "bg-sky-50 text-sky-800 border-sky-200",
  advanced: "bg-amber-50 text-amber-800 border-amber-200",
  pro: "bg-rose-50 text-rose-800 border-rose-200",
};

const ALIASES: Record<string, ChapterLevel> = {
  beginner: "beginner",
  basic: "beginner",
  intro: "beginner",
  foundation: "beginner",
  intermediate: "intermediate",
  mid: "intermediate",
  medium: "intermediate",
  advanced: "advanced",
  pro: "pro",
  expert: "pro",
  professional: "pro",
};

/** Map legacy/free-form values ("Beginner", "Mid", "expert") to a ChapterLevel. */
export function normalizeLevel(value: unknown): ChapterLevel | undefined {
  if (typeof value !== "string") return undefined;
  return ALIASES[value.trim().toLowerCase()];
}

/** Quarter of the ordered list: index 0..total-1 → beginner/intermediate/advanced/pro. */
export function levelForPosition(index: number, total: number): ChapterLevel {
  if (total <= 0 || index <= 0) return "beginner";
  const q = Math.min(CHAPTER_LEVELS.length - 1, Math.floor((index * CHAPTER_LEVELS.length) / total));
  return CHAPTER_LEVELS[q];
}

type LevelInput = { id?: string; parentId?: string; level?: unknown };

/** Effective level for every chapter, in the same order as `chapters` (TOC order). */
export function resolveChapterLevels(chapters: readonly LevelInput[]): ChapterLevel[] {
  const out: ChapterLevel[] = [];
  const byId = new Map<string, ChapterLevel>();
  chapters.forEach((ch, i) => {
    const explicit = normalizeLevel(ch.level);
    const inherited = !explicit && ch.parentId ? byId.get(ch.parentId) : undefined;
    const lvl = explicit || inherited || levelForPosition(i, chapters.length);
    out.push(lvl);
    if (ch.id) byId.set(ch.id, lvl);
  });
  return out;
}

export function countLevels(levels: readonly ChapterLevel[]): Record<ChapterLevel, number> {
  const counts: Record<ChapterLevel, number> = { beginner: 0, intermediate: 0, advanced: 0, pro: 0 };
  for (const l of levels) counts[l] += 1;
  return counts;
}

export function matchesLevel(level: ChapterLevel, filter: LevelFilter): boolean {
  return filter === "all" || level === filter;
}

export function parseLevelFilter(raw: unknown): LevelFilter {
  if (raw === "all") return "all";
  return normalizeLevel(raw) || "all";
}

/** Next (dir=1) / previous (dir=-1) chapter index matching the filter, or null. */
export function stepWithinFilter(
  levels: readonly ChapterLevel[],
  filter: LevelFilter,
  from: number,
  dir: 1 | -1
): number | null {
  for (let i = from + dir; i >= 0 && i < levels.length; i += dir) {
    if (matchesLevel(levels[i], filter)) return i;
  }
  return null;
}

/** Base key for the per-manual level selection; pass through userScope's scoped helpers. */
export function levelFilterStoreKey(manualId: string) {
  return `hearth_manual_level_filter_${manualId}`;
}
