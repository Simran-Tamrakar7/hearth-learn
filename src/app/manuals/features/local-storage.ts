/* ============================================================================
 * HEADING: SHARED — manual storage (user manuals, edits, hidden manuals)
 * Used by: /manuals, /manuals/[slug], /dashboard, categorization.tsx.
 *
 * How saving works:
 *   1. Every read/write goes through readManualData / writeManualData.
 *   2. Those use localStorage scoped to the signed-in user (`<key>::<userId>`),
 *      so pages can read synchronously and two people on one browser never mix.
 *   3. Each write is also sent to /api/manuals/content (ManualContent table),
 *      and syncManualContent() pulls the account copy on sign-in. That is what
 *      makes manuals survive refresh, another device or a cleared browser.
 * Keys that are synced: src/lib/manualContent.ts
 * ========================================================================== */

import { isKeptBuiltinSlug, KEPT_BUILTIN_SLUGS } from "@/app/manuals/registry";
import type { ManualChapter, ManualItem } from "@/app/manuals/types";
import { useEffect, useState } from "react";
import { appUserId, isScopeReady, pinsStoreKey, progressStoreKey, readScopedRaw, removeScopedRaw, subscribeUserScope, writeScopedRaw } from "@/lib/userScope";
import {
  HIDDEN_MANUALS_KEY as HIDDEN,
    USER_MANUALS_KEY as STORE,
  isSyncedManualKey,
  manualEditsKey,
} from "@/lib/manualContent";
import { slugifyManualTitle } from "./addManual";

const EVENT = "hearth_user_manuals_updated";
/** Fired after the account copy has been loaded (pages re-read their saved edits). */
export const MANUAL_SYNC_EVENT = "hearth_manual_content_synced";
const CATEGORIES_EVENT = "hearth_manual_categories_updated";

// ---------------------------------------------------------------------------
// Storage primitives: per-user localStorage + account sync
// ---------------------------------------------------------------------------

export function readManualData(key: string): string | null {
  return readScopedRaw(key);
}

/** Save (or with `null`, delete) a manual storage key locally and on the account. */
export function writeManualData(key: string, value: string | null) {
  if (value == null) removeScopedRaw(key);
  else writeScopedRaw(key, value);
  queueServerSave(key, value);
}

export function readManualJson<T>(key: string): T | null {
  try {
    const raw = readManualData(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

const pending = new Map<string, string | null>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;

function queueServerSave(key: string, value: string | null) {
  if (typeof window === "undefined" || !isSyncedManualKey(key) || appUserId() === "anon") return;
  pending.set(key, value);
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => void flushManualSaves(), 600);
}

/** Send queued writes now. `keepalive` lets the last edit through when the tab closes. */
export async function flushManualSaves(keepalive = false) {
  clearTimeout(flushTimer);
  const batch = [...pending.entries()];
  pending.clear();
  await Promise.all(
    batch.map(([key, value]) =>
      (value == null
        ? fetch(`/api/manuals/content?key=${encodeURIComponent(key)}`, { method: "DELETE", keepalive })
        : fetch("/api/manuals/content", {
            method: "PUT",
            keepalive,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key, value }),
          })
      ).catch(() => undefined)
    )
  );
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => void flushManualSaves(true));
}

/** Synced keys present in this browser for the current user (scoped, or legacy unscoped). */
function localManualKeys(): string[] {
  const uid = appUserId();
  const keys = new Set<string>();
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k) continue;
    const [base, owner] = k.split("::");
    if (owner !== undefined && owner !== uid) continue;
    if (isSyncedManualKey(base)) keys.add(base);
  }
  return [...keys];
}

let syncedFor: string | null = null;
let syncInFlight: Promise<void> | null = null;

/** True once this user's manual data can be trusted (account copy loaded, or signed out). */
export function manualContentReady() {
  return isScopeReady() && (appUserId() === "anon" || syncedFor === appUserId());
}

/**
 * Load the account copy into this browser (account wins), then upload anything
 * that only exists locally — first sign-in after this change, or after the
 * server database was reset. Called from Providers after sign-in.
 */
export function syncManualContent(): Promise<void> {
  const uid = appUserId();
  if (typeof window === "undefined" || uid === "anon" || syncedFor === uid) return Promise.resolve();
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    try {
      const res = await fetch("/api/manuals/content", { cache: "no-store" });
      if (res.ok) {
        const { items } = (await res.json()) as { items: Record<string, string> };
        for (const [key, value] of Object.entries(items || {})) {
          if (isSyncedManualKey(key) && typeof value === "string") writeScopedRaw(key, value);
        }
        for (const key of localManualKeys()) {
          if (items && key in items) continue;
          const value = readScopedRaw(key);
          if (value != null) queueServerSave(key, value);
        }
      }
    } catch {
      /* offline: keep working from the browser copy */
    } finally {
      if (appUserId() === uid) syncedFor = uid;
      syncInFlight = null;
      purgeRemovedManualCatalog();
      window.dispatchEvent(new Event(EVENT));
      window.dispatchEvent(new Event(CATEGORIES_EVENT));
      window.dispatchEvent(new Event(MANUAL_SYNC_EVENT));
    }
  })();
  return syncInFlight;
}

/** Re-render counter for pages that read saved manual edits in an effect. */
export function useManualContentVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(MANUAL_SYNC_EVENT, bump);
    const unsub = subscribeUserScope(bump);
    return () => {
      window.removeEventListener(MANUAL_SYNC_EVENT, bump);
      unsub();
    };
  }, []);
  return version;
}

// ---------------------------------------------------------------------------
// Manual catalog data
// ---------------------------------------------------------------------------

const COVERS = [
  "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?auto=format&fit=crop&w=800&q=80",
];

export const slugifyTitle = slugifyManualTitle;

function hoursLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.round((minutes / 60) * 10) / 10} hours`;
}

function splitBlocks(text: string): { heading: string; level: number; body: string }[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: { heading: string; level: number; body: string }[] = [];
  let heading = "";
  let level = 0;
  let body: string[] = [];
  const flush = () => {
    const b = body.join("\n").trim();
    if (!heading && !b) return;
    blocks.push({ heading: heading || "Untitled", level: level || 2, body: b });
    heading = "";
    level = 0;
    body = [];
  };
  for (const line of lines) {
    const m = /^(#{1,3})\s+(.+)$/.exec(line.trim());
    const part = /^Part\s+\d+\s*[·•:\-–—]\s*(.+)$/i.exec(line.trim());
    const numbered = /^\[?(\d+)\.(\d+)\]?\s+(.+)$/.exec(line.trim());
    if (m) {
      flush();
      level = m[1].length;
      heading = m[2].trim();
    } else if (part) {
      flush();
      level = 1;
      heading = part[1].trim();
    } else if (numbered) {
      flush();
      level = 2;
      heading = numbered[3].trim();
    } else {
      body.push(line);
    }
  }
  flush();
  return blocks;
}

function chapterFrom(title: string, subtitle: string, body: string, order: number, parentId?: string): ManualChapter {
  const paras = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const overview = paras[0] || body.slice(0, 400) || `Notes on ${title}.`;
  const why = paras[1] || `Why it matters: ${title} is part of this manual so the notes stay usable as a lesson.`;
  const when = paras[2] || "Use this chapter when you need the details captured in the source notes.";
  const rest = paras.slice(3).join("\n\n");
  const md = [`# ${title}`, overview, rest ? `## Notes\n\n${rest}` : "", `## Why it matters\n\n${why}`, `## When to use it\n\n${when}`]
    .filter(Boolean)
    .join("\n\n");
  const minutes = Math.max(8, Math.min(40, Math.round(body.split(/\s+/).length / 40) || 15));
  return {
    id: `ai-ch-${order}-${slugifyTitle(title)}`,
    order,
    slug: `ch-${order}`,
    title,
    subtitle,
    estimatedMinutes: minutes,
    overviewText: overview,
    why,
    when,
    contentMarkdown: md,
    summaryMarkdown: overview.slice(0, 280),
    aiSummary: overview.slice(0, 280),
    customSummary: "",
    exercises: [],
    resourceLinks: [],
    ...(parentId ? { parentId } : {}),
  };
}

function isPartHeading(heading: string) {
  return /^Part\s+\d+\b/i.test(heading.trim());
}

function partLabel(heading: string) {
  const m = /^Part\s+\d+\s*[·•:\-–—]\s*(.+)$/i.exec(heading.trim());
  return (m?.[1] || heading.replace(/^Part\s+\d+\s*/, "") || heading).trim();
}

/** If the paste has no headings, split paragraphs into Part 1 chapters. */
export function ensureManualHeadings(raw: string, forcedTitle?: string): string {
  const text = raw.trim();
  if (/^#{1,3}\s+/m.test(text) || /^Part\s+\d+/im.test(text)) {
    if (forcedTitle && !/^#\s+/m.test(text)) return `# ${forcedTitle}\n\n${text}`;
    return text;
  }
  const paras = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const title =
    forcedTitle ||
    paras[0]?.split(/[.!?\n]/)[0].slice(0, 80).trim() ||
    "Untitled manual";
  const bodyParas = !forcedTitle && paras[0] && paras[0].length < 100 && paras.length > 1 ? paras.slice(1) : paras;
  if (bodyParas.length === 0) return `# ${title}\n\n${text}`;
  const chapters = bodyParas.map((p) => {
    const h = p.split(/[.!?\n]/)[0].slice(0, 70).trim() || "Notes";
    return `## ${h}\n\n${p}`;
  });
  return [`# ${title}`, `Part 1 · Notes`, ...chapters].join("\n\n");
}

/** Turn pasted notes into a Hearth manual (parts + chapters, same shape as catalog entries). */
export function notesToManual(raw: string, forcedTitle?: string): ManualItem {
  if (!raw.trim()) {
    throw new Error("Paste some notes first.");
  }
  const text = ensureManualHeadings(raw.trim(), forcedTitle);

  const blocks = splitBlocks(text);
  const first = blocks[0];
  const titleFromH1 = first && first.level === 1 ? first.heading : "";
  const title = (forcedTitle || titleFromH1 || first?.heading || "Untitled manual").replace(/^#+\s*/, "");
  const start = titleFromH1 ? 1 : 0;

  const chapters: ManualChapter[] = [];
  let partName = "Part 1 · Notes";
  let order = 1;

  const rest = blocks.slice(start);
  if (rest.length === 0) {
    chapters.push(chapterFrom(title, partName, text, 1));
  } else {
    for (const b of rest) {
      if (b.level === 1 || isPartHeading(b.heading)) {
        partName = partLabel(b.heading);
        if (b.body.trim()) {
          const body = b.body.trim();
          const isSummaryOnly = !body.includes("\n") && body.length < 200;
          if (!isSummaryOnly) {
            const chapTitle = isPartHeading(b.heading) ? partName : b.heading;
            chapters.push(chapterFrom(chapTitle, partName, b.body, order++));
          }
        }
      } else if (b.level >= 3 && chapters.length > 0) {
        const last = chapters[chapters.length - 1];
        const parentId = last.parentId || last.id;
        chapters.push(chapterFrom(b.heading, partName, b.body || b.heading, order++, parentId));
      } else {
        chapters.push(chapterFrom(b.heading, partName, b.body || b.heading, order++));
      }
    }
  }

  if (chapters.length === 0) {
    chapters.push(chapterFrom(title, partName, text, 1));
  }

  const minutes = chapters.reduce((n, c) => n + c.estimatedMinutes, 0);
  const slugBase = `ai-${slugifyTitle(title)}`;
  const cover = COVERS[Math.abs(title.length) % COVERS.length];
  return {
    id: `manual-${slugBase}`,
    slug: slugBase,
    title,
    category: "AI & Prompting",
    description: chapters[0]?.overviewText?.slice(0, 220) || `AI-generated manual from notes: ${title}`,
    chapterCount: chapters.length,
    estimatedTime: hoursLabel(minutes),
    icon: "Sparkles",
    coverImage: cover,
    chapters,
  };
}

export function getUserManuals(): ManualItem[] {
  if (typeof window === "undefined") return [];
  const parsed = readManualJson<ManualItem[]>(STORE);
  return Array.isArray(parsed) ? parsed : [];
}

function writeUserManuals(items: ManualItem[]) {
  writeManualData(STORE, JSON.stringify(items));
  window.dispatchEvent(new Event(EVENT));
}

export function getUserManual(slug: string): ManualItem | undefined {
  return getUserManuals().find((m) => m.slug === slug || m.id === slug || m.id === `manual-${slug}`);
}

export function emptyManual(
  title: string,
  opts?: { category?: string; tags?: string[]; coverImage?: string; description?: string; slug?: string }
): ManualItem {
  const t = title.trim() || "Untitled manual";
  // opts.slug: caller-picked unique slug (AddManualControl); default keeps the historic `user-<title>` form.
  const slug = opts?.slug || `user-${slugifyTitle(t)}`;
  const chapter: ManualChapter = {
    id: `ch-${slug}`,
    order: 1,
    slug: "ch-1",
    title: "Untitled chapter",
    subtitle: "Part 1 · Getting started",
    partKey: "part-0",
    estimatedMinutes: 15,
    contentMarkdown: "",
    customSummary: "",
    aiSummary: "",
    overviewText: "",
    why: "",
    when: "",
    exercises: [],
    resourceLinks: [],
  };
  return {
    id: `manual-${slug}`,
    slug,
    title: t,
    category: opts?.category?.trim() || "Foundations",
    tags: (opts?.tags || []).map((x) => x.trim()).filter(Boolean),
    description: opts?.description?.trim() || "",
    chapterCount: 1,
    estimatedTime: "15 min",
    icon: "BookOpen",
    coverImage: opts?.coverImage?.trim() || COVERS[Math.abs(t.length) % COVERS.length],
    chapters: [chapter],
  };
}

/** Saved edits for one manual (title, tags, cover, chapters …) or null. */
export function readManualEdits(manualId: string): Record<string, unknown> | null {
  const parsed = readManualJson<Record<string, unknown>>(manualEditsKey(manualId));
  return parsed && typeof parsed === "object" ? parsed : null;
}

export function writeManualEdits(manualId: string, data: Record<string, unknown> | null) {
  writeManualData(manualEditsKey(manualId), data ? JSON.stringify(data) : null);
}

/** Every manual id that has saved edits for this user. */
export function manualIdsWithEdits(): string[] {
  if (typeof window === "undefined") return [];
  const prefix = manualEditsKey("");
  return localManualKeys().filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
}

/** Overlay category/tags/title from the reader’s custom-data blob onto a catalog row. */
export function applyManualOverlay(manual: ManualItem): ManualItem {
  if (typeof window === "undefined") return { ...manual, tags: manual.tags || [] };
  try {
    const parsed = readManualEdits(manual.id) as Record<string, any> | null; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!parsed) return { ...manual, tags: manual.tags || [] };
    return {
      ...manual,
      title: typeof parsed.title === "string" && parsed.title ? parsed.title : manual.title,
      description: typeof parsed.description === "string" ? parsed.description : manual.description,
      category: typeof parsed.category === "string" && parsed.category ? parsed.category : manual.category,
      tags: Array.isArray(parsed.tags)
        ? parsed.tags.filter((t: unknown) => typeof t === "string" && t.trim()).map((t: string) => t.trim())
        : manual.tags || [],
      coverImage:
        typeof parsed.coverImage === "string" && parsed.coverImage.trim()
          ? parsed.coverImage.trim()
          : manual.coverImage,
    };
  } catch {
    return { ...manual, tags: manual.tags || [] };
  }
}

export function mergeHiddenSlug(ids: string[], slug: string): string[] {
  const s = slug.trim();
  if (!s || ids.includes(s)) return ids;
  return [...ids, s];
}

export function hiddenManualSlugs(): Set<string> {
  if (typeof window === "undefined") return new Set();
  const parsed = readManualJson<unknown[]>(HIDDEN);
  return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []);
}

function unpinSlug(slug: string) {
  try {
    const raw = readScopedRaw(pinsStoreKey());
    if (!raw) return;
    const pins = JSON.parse(raw);
    if (!Array.isArray(pins)) return;
    const ids = new Set([`man-${slug}`]);
    if (slug === "git-version-control") ids.add("man-git");
    const next = pins.filter(
      (p: { id?: string; url?: string }) =>
        !ids.has(String(p.id || "")) && !String(p.url || "").includes(`/manuals/${slug}`)
    );
    writeScopedRaw(pinsStoreKey(), JSON.stringify(next));
    window.dispatchEvent(new Event("hearth_pins_updated"));
  } catch {
    /* pin cleanup is best-effort */
  }
}

/** Manual id inside a storage key, e.g. "hearth_manual_level_filter_manual-cypress" → "manual-cypress". */
function manualIdInKey(key: string): string | null {
  return key.match(/manual-[a-z0-9-]+/)?.[0] ?? null;
}

/**
 * Tidy-up run on /manuals and after sync: forget data that belongs to manuals
 * which no longer exist (removed builtins). User manuals, their edits,
 * categories and non-manual pins are never touched.
 */
export function purgeRemovedManualCatalog() {
  if (typeof window === "undefined" || !manualContentReady()) return;
  const validIds = new Set([
    ...KEPT_BUILTIN_SLUGS.map((s) => `manual-${s}`),
    ...getUserManuals().map((m) => m.id),
  ]);
  const validSlugs = new Set([...KEPT_BUILTIN_SLUGS, ...getUserManuals().map((m) => m.slug)] as string[]);

  // Kept builtins always belong on /manuals ("Delete manual" used to hide them forever).
  const hidden = [...hiddenManualSlugs()];
  const keptHidden = hidden.filter((s) => !isKeptBuiltinSlug(s));
  if (keptHidden.length !== hidden.length) writeManualData(HIDDEN, JSON.stringify(keptHidden));

  try {
    const pins = JSON.parse(readScopedRaw(pinsStoreKey()) || "[]");
    if (Array.isArray(pins)) {
      const next = pins.filter((p: { url?: string }) => {
        const slug = String(p.url || "").match(/\/manuals\/([^/?#]+)/)?.[1];
        return !slug || validSlugs.has(slug);
      });
      if (next.length !== pins.length) {
        writeScopedRaw(pinsStoreKey(), JSON.stringify(next));
        window.dispatchEvent(new Event("hearth_pins_updated"));
      }
    }
  } catch {
    /* best-effort */
  }

  const uid = appUserId();
  const stale: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k?.startsWith("hearth_manual_")) continue;
    const [base, owner] = k.split("::");
    if (owner !== undefined && owner !== uid) continue;
    const id = manualIdInKey(base);
    if (id && !validIds.has(id)) stale.push(base);
  }
  for (const base of stale) {
    if (isSyncedManualKey(base)) writeManualData(base, null);
    else {
      removeScopedRaw(base);
      localStorage.removeItem(base);
    }
  }
}

export function hideManual(slug: string): boolean {
  if (typeof window === "undefined") return false;
  if (isKeptBuiltinSlug(slug)) return false;
  writeManualData(HIDDEN, JSON.stringify(mergeHiddenSlug([...hiddenManualSlugs()], slug)));
  unpinSlug(slug);
  window.dispatchEvent(new Event(EVENT));
  return true;
}

/** User manuals are deleted. Builtin manuals are hidden from this user's catalog. */
export function removeCatalogManual(slug: string): "deleted" | "hidden" | false {
  if (getUserManual(slug)) return deleteUserManual(slug) ? "deleted" : false;
  return hideManual(slug) ? "hidden" : false;
}

/** Delete a user manual with its edits, reading progress and pins. */
export function deleteUserManual(slug: string): boolean {
  if (typeof window === "undefined") return false;
  const found = getUserManual(slug);
  if (!found) return false;
  writeManualEdits(found.id, null);
  removeScopedRaw(progressStoreKey(found.id));
  unpinSlug(found.slug);
  writeUserManuals(getUserManuals().filter((m) => m.slug !== found.slug));
  return true;
}

export function mapUserManuals(fn: (m: ManualItem) => ManualItem) {
  if (typeof window === "undefined") return;
  writeUserManuals(getUserManuals().map(fn));
}

/** Create or update a user manual (matched by slug; position in the list is kept). */
export function saveUserManual(manual: ManualItem): ManualItem {
  const all = getUserManuals();
  const next = { ...manual, id: `manual-${manual.slug}`, chapterCount: manual.chapters.length };
  const at = all.findIndex((m) => m.slug === manual.slug);
  if (at >= 0) all[at] = next;
  else all.unshift(next);
  writeUserManuals(all);
  return next;
}

export function subscribeUserManuals(onChange: (items: ManualItem[]) => void) {
  if (typeof window === "undefined") return () => {};
  const emit = () => onChange(getUserManuals());
  emit();
  window.addEventListener(EVENT, emit);
  window.addEventListener("storage", emit);
  const unsubScope = subscribeUserScope(emit);
  return () => {
    window.removeEventListener(EVENT, emit);
    window.removeEventListener("storage", emit);
    unsubScope();
  };
}
