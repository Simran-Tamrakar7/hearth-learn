/* ============================================================================
 * HEADING: SHARED — manual storage (browser cache of the database)
 * Used by: /manuals, /manuals/[slug], /dashboard, categorization.tsx.
 *
 * Where manuals live:
 *   - The database (Manual table, /api/manuals) is the source of truth.
 *       SHARED  = official manuals (built-in + admin-published), read by everyone.
 *       PRIVATE = a learner's own manuals, only they (and the admin) see them.
 *     Who may change what: src/lib/manualAccess.ts (checked again on the server).
 *   - This file keeps a per-user browser copy (`hearth_manuals_db_v2::<userId>`)
 *     so pages can read synchronously. It is refreshed from the server on sign-in
 *     and replaced by the server copy whenever a save is rejected (409 = someone
 *     saved a newer version), so old browser data never overwrites newer data.
 *   - Saves are queued per manual, sent after 600 ms (and when the tab closes),
 *     with the version they were based on. Failures show a toast and retry.
 *   - Hidden manuals + the category list are per-user preferences saved through
 *     /api/manuals/content (writeManualData).
 *   - Manuals made by an older version only in this browser (`hearth_user_manuals_v1`)
 *     are uploaded once as PRIVATE manuals, then removed locally.
 * ========================================================================== */

import { isKeptBuiltinSlug, KEPT_BUILTIN_SLUGS } from "@/app/manuals/registry";
import type { ManualChapter, ManualItem } from "@/app/manuals/types";
import { useEffect, useState } from "react";
import { showToast } from "@/components/ui/Toast";
import { appUserId, isScopeReady, pinsStoreKey, progressStoreKey, readScopedRaw, removeScopedRaw, subscribeUserScope, writeScopedRaw } from "@/lib/userScope";
import {
  HIDDEN_MANUALS_KEY as HIDDEN,
  USER_MANUALS_KEY as LEGACY_STORE,
  isWritablePreferenceKey,
  manualEditsKey,
} from "@/lib/manualContent";
import { slugifyManualTitle } from "./addManual";

const EVENT = "hearth_user_manuals_updated";
/** Fired when manuals were (re)loaded from the server: pages re-read their saved edits. */
export const MANUAL_SYNC_EVENT = "hearth_manual_content_synced";
const CATEGORIES_EVENT = "hearth_manual_categories_updated";
const CACHE = "hearth_manuals_db_v2";

export type Visibility = "SHARED" | "PRIVATE";

/** One manual as the server returned it (see ManualDto in src/lib/manualStore.ts). */
export type ManualRecord = {
  slug: string;
  source: "BUILTIN" | "USER";
  visibility: Visibility;
  ownerId: string | null;
  ownerName: string | null;
  version: number;
  updatedAt?: string;
  access: { canEdit: boolean; canDelete: boolean; isOwner: boolean };
  data: Record<string, unknown>;
};

// ---------------------------------------------------------------------------
// Preferences (hidden manuals, categories): per-user localStorage + account copy
// ---------------------------------------------------------------------------

export function readManualData(key: string): string | null {
  return readScopedRaw(key);
}

/** Save (or with `null`, delete) a preference key locally and on the account. */
export function writeManualData(key: string, value: string | null) {
  if (value == null) removeScopedRaw(key);
  else writeScopedRaw(key, value);
  queuePreferenceSave(key, value);
}

export function readManualJson<T>(key: string): T | null {
  try {
    const raw = readManualData(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

const pendingPrefs = new Map<string, string | null>();

function queuePreferenceSave(key: string, value: string | null) {
  if (typeof window === "undefined" || !isWritablePreferenceKey(key) || appUserId() === "anon") return;
  pendingPrefs.set(key, value);
  scheduleFlush();
}

async function flushPreferences(keepalive: boolean) {
  const batch = [...pendingPrefs.entries()];
  pendingPrefs.clear();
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

// ---------------------------------------------------------------------------
// Manuals: in-memory + browser cache of the database rows
// ---------------------------------------------------------------------------

let rows = new Map<string, ManualRecord>();
let rowsFor: string | null = null;
let canEditShared = false;
let canCreatePrivate = false;

function rowMap() {
  const uid = appUserId();
  if (rowsFor !== uid) {
    rowsFor = uid;
    rows = new Map();
    if (typeof window !== "undefined") {
      try {
        const cached = JSON.parse(readScopedRaw(CACHE) || "[]") as ManualRecord[];
        for (const r of Array.isArray(cached) ? cached : []) if (r?.slug) rows.set(r.slug, r);
      } catch {
        /* corrupt cache: the server copy replaces it on sign-in */
      }
    }
  }
  return rows;
}

function persistCache() {
  if (typeof window === "undefined" || appUserId() === "anon") return;
  writeScopedRaw(CACHE, JSON.stringify([...rowMap().values()]));
}

function changed(reloaded = false) {
  persistCache();
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(EVENT));
  if (reloaded) window.dispatchEvent(new Event(MANUAL_SYNC_EVENT));
}

const slugOf = (idOrSlug: string) => idOrSlug.replace(/^manual-/, "");

/** Server row (or null) for a manual slug or id. */
export function getManualRecord(idOrSlug: string): ManualRecord | null {
  if (typeof window === "undefined") return null;
  return rowMap().get(slugOf(idOrSlug)) ?? null;
}

/** May the signed-in user change this manual? (Built-in without saved edits: admin only.) */
export function manualAccessFor(idOrSlug: string): ManualRecord["access"] & { visibility: Visibility; ownerName: string | null } {
  const slug = slugOf(idOrSlug);
  const row = getManualRecord(slug);
  if (row) return { ...row.access, visibility: row.visibility, ownerName: row.ownerName };
  const builtin = isKeptBuiltinSlug(slug);
  return { canEdit: builtin && canEditShared, canDelete: false, isOwner: false, visibility: "SHARED", ownerName: null };
}

/** Admin: may publish / edit shared manuals. */
export function canPublishShared() {
  return canEditShared;
}

/** May create a private manual (needs the Create permission from the admin). */
export function canCreatePrivateManual() {
  return canCreatePrivate;
}

/** Re-render when manuals or their access change. */
export function useManualAccess(idOrSlug: string) {
  const [, setTick] = useState(0);
  useEffect(() => subscribeUserManuals(() => setTick((t) => t + 1)), []);
  return { ...manualAccessFor(idOrSlug), ready: manualContentReady() };
}

// ---------------------------------------------------------------------------
// Save queue (per manual, versioned)
// ---------------------------------------------------------------------------

const dirty = new Set<string>();
const inFlight = new Set<string>();
const pendingDeletes = new Set<string>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let retryDelay = 0;

function scheduleFlush(ms = 600) {
  if (typeof window === "undefined") return;
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => void flushManualSaves(), ms);
}

function queueManualSave(slug: string) {
  if (typeof window === "undefined" || appUserId() === "anon") return;
  dirty.add(slug);
  scheduleFlush();
}

/** True while there are changes not yet confirmed by the server. */
export function hasUnsavedManualChanges() {
  return dirty.size > 0 || inFlight.size > 0 || pendingDeletes.size > 0;
}

/** Send queued saves now. `keepalive` lets the last edit through when the tab closes. */
export async function flushManualSaves(keepalive = false) {
  clearTimeout(flushTimer);
  await Promise.all([
    flushPreferences(keepalive),
    ...[...dirty].filter((s) => !inFlight.has(s)).map((s) => pushManual(s, keepalive)),
  ]);
}

function saveFailed(title: string, description: string) {
  showToast({ type: "error", title, description });
}

async function pushManual(slug: string, keepalive: boolean) {
  const row = rowMap().get(slug);
  dirty.delete(slug);
  if (!row || !row.access.canEdit && !(row.source === "BUILTIN" && canEditShared)) return;
  inFlight.add(slug);
  const sentData = row.data;
  try {
    const res = await fetch(`/api/manuals/${encodeURIComponent(slug)}`, {
      method: "PUT",
      keepalive: keepalive && JSON.stringify(sentData).length < 60_000,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseVersion: row.version, data: sentData }),
    });
    const body = (await res.json().catch(() => null)) as { manual?: ManualRecord | null; error?: string } | null;
    if (res.ok && body?.manual) {
      retryDelay = 0;
      const current = rowMap().get(slug);
      // Edited again while this save was in flight: keep the newer local data, take the new version.
      rowMap().set(slug, current && current.data !== sentData ? { ...body.manual, data: current.data } : body.manual);
      persistCache();
      return;
    }
    if (res.status === 409) {
      dirty.delete(slug);
      if (body?.manual) rowMap().set(slug, body.manual);
      else rowMap().delete(slug);
      changed(true);
      saveFailed("Not saved — newer version found", body?.error || "This manual was changed elsewhere. Reload the page to get the latest version, then redo your change.");
      return;
    }
    if (res.status === 401 || res.status === 403 || res.status === 404 || res.status === 400 || res.status === 413) {
      dirty.delete(slug);
      saveFailed("Not saved", body?.error || "You can't change this manual.");
      void loadManuals(true);
      return;
    }
    throw new Error(body?.error || `HTTP ${res.status}`);
  } catch {
    // Network / server error: keep the change and retry with back-off.
    dirty.add(slug);
    retryDelay = Math.min(retryDelay ? retryDelay * 2 : 3000, 60_000);
    if (retryDelay === 3000) saveFailed("Couldn't save yet", "Your change is kept in this browser and will be retried automatically.");
    scheduleFlush(retryDelay);
  } finally {
    inFlight.delete(slug);
    if (dirty.has(slug) && retryDelay === 0) scheduleFlush();
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => void flushManualSaves(true));
  window.addEventListener("online", () => void flushManualSaves());
  window.addEventListener("beforeunload", (e) => {
    if (dirty.size || inFlight.size) e.preventDefault();
  });
}

// ---------------------------------------------------------------------------
// Loading from the server (sign-in) + one-time upload of old browser-only data
// ---------------------------------------------------------------------------

let loadedFor: string | null = null;
let loadInFlight: Promise<void> | null = null;

/** True once this user's manuals were loaded from the server (or signed out). */
export function manualContentReady() {
  return isScopeReady() && (appUserId() === "anon" || loadedFor === appUserId());
}

/** Fetch the user's manuals (shared + own private). Unsaved local edits are kept on top. */
export function loadManuals(force = false): Promise<void> {
  const uid = appUserId();
  if (typeof window === "undefined" || uid === "anon") return Promise.resolve();
  if (!force && loadedFor === uid) return Promise.resolve();
  if (loadInFlight) return loadInFlight;
  loadInFlight = (async () => {
    try {
      const res = await fetch("/api/manuals?scope=all", { cache: "no-store" }); // scope=all only counts for the admin
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { manuals: ManualRecord[]; canEditShared?: boolean; canCreatePrivate?: boolean };
      if (appUserId() !== uid) return;
      canEditShared = Boolean(body.canEditShared);
      canCreatePrivate = Boolean(body.canCreatePrivate);
      const next = new Map<string, ManualRecord>();
      for (const r of body.manuals || []) {
        const local = rowMap().get(r.slug);
        // A change still waiting to be sent stays on top of the server copy (same version only).
        next.set(r.slug, local && dirty.has(r.slug) && local.version === r.version ? { ...r, data: local.data } : r);
      }
      rows = next;
      rowsFor = uid;
      if (!force) await uploadLegacyBrowserManuals();
    } catch {
      if (!force) saveFailed("Working offline", "Showing the manuals saved in this browser. Changes will be saved when the connection is back.");
    } finally {
      if (appUserId() === uid) loadedFor = uid;
      loadInFlight = null;
      purgeRemovedManualCatalog();
      changed(true);
    }
  })();
  return loadInFlight;
}

function legacyEdits(manualId: string): Record<string, unknown> | null {
  for (const raw of [readScopedRaw(manualEditsKey(manualId))]) {
    try {
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      /* ignore */
    }
  }
  return null;
}

/**
 * Manuals created before manuals were stored in the database and that only exist
 * in this browser: upload them once as PRIVATE (owner = you, set by the server).
 * Local copies are removed only after the server confirmed. Built-in edits are
 * uploaded only for the admin and only when no official edits exist yet.
 */
async function uploadLegacyBrowserManuals() {
  let legacy: ManualItem[] = [];
  try {
    const parsed = JSON.parse(readScopedRaw(LEGACY_STORE) || "[]");
    legacy = Array.isArray(parsed) ? parsed : [];
  } catch {
    legacy = [];
  }
  const left: ManualItem[] = [];
  for (const m of legacy) {
    if (!m?.slug || !m.title) continue;
    const edits = legacyEdits(m.id || `manual-${m.slug}`);
    const data = { ...m, chapters: Array.isArray(m.chapters) ? m.chapters : [], ...(edits ? { customData: edits } : {}) };
    try {
      const res = await fetch("/api/manuals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ legacy: true, visibility: "PRIVATE", slug: m.slug, data }),
      });
      const body = (await res.json().catch(() => null)) as { manual?: ManualRecord } | null;
      if (!res.ok || !body?.manual) throw new Error();
      rowMap().set(body.manual.slug, body.manual);
      removeScopedRaw(manualEditsKey(m.id || `manual-${m.slug}`));
    } catch {
      left.push(m); // keep it locally; try again next sign-in
    }
  }
  if (legacy.length) {
    if (left.length) writeScopedRaw(LEGACY_STORE, JSON.stringify(left));
    else removeScopedRaw(LEGACY_STORE);
    if (left.length) saveFailed("Some manuals are only in this browser", `${left.length} manual(s) could not be saved to your account yet (you may need the Create permission). They are kept here.`);
  }
  if (canEditShared) {
    for (const slug of KEPT_BUILTIN_SLUGS) {
      const edits = legacyEdits(`manual-${slug}`);
      if (!edits || rowMap().has(slug)) continue;
      const res = await fetch(`/api/manuals/${slug}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseVersion: 0, data: edits }),
      }).catch(() => null);
      const body = res?.ok ? ((await res.json().catch(() => null)) as { manual?: ManualRecord } | null) : null;
      if (body?.manual) {
        rowMap().set(slug, body.manual);
        removeScopedRaw(manualEditsKey(`manual-${slug}`));
      }
    }
  }
}

/**
 * Sign-in: load preferences (account wins, local-only ones are uploaded), then
 * the manuals. Called from Providers.
 */
export async function syncManualContent(): Promise<void> {
  const uid = appUserId();
  if (typeof window === "undefined" || uid === "anon" || loadedFor === uid) return;
  try {
    const res = await fetch("/api/manuals/content", { cache: "no-store" });
    if (res.ok) {
      const { items } = (await res.json()) as { items: Record<string, string> };
      for (const [key, value] of Object.entries(items || {})) {
        if (isWritablePreferenceKey(key) && typeof value === "string") writeScopedRaw(key, value);
      }
      for (const key of [HIDDEN, "hearth_manual_categories"]) {
        if (items && key in items) continue;
        const value = readScopedRaw(key);
        if (value != null) queuePreferenceSave(key, value);
      }
    }
  } catch {
    /* offline: keep the browser copy */
  }
  window.dispatchEvent(new Event(CATEGORIES_EVENT));
  await loadManuals();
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

function toManualItem(row: ManualRecord): ManualItem {
  const d = row.data as Partial<ManualItem>;
  const chapters = Array.isArray(d.chapters) ? d.chapters : [];
  return {
    ...(d as ManualItem),
    id: `manual-${row.slug}`,
    slug: row.slug,
    title: d.title || "Untitled manual",
    tags: Array.isArray(d.tags) ? d.tags : [],
    chapters,
    chapterCount: chapters.length,
  };
}

/** Manuals created in the app that this user can see (shared + own private; admin: also others' private). */
export function getUserManuals(): ManualItem[] {
  if (typeof window === "undefined") return [];
  return [...rowMap().values()].filter((r) => r.source === "USER").map(toManualItem);
}

export function getUserManual(slug: string): ManualItem | undefined {
  const row = getManualRecord(slug);
  return row && row.source === "USER" ? toManualItem(row) : undefined;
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

/** Saved edits for one manual (title, tags, cover, chapters …) or null.
 *  Built-in: the official edits row. App-made manual: its `customData`. */
export function readManualEdits(manualId: string): Record<string, unknown> | null {
  const row = getManualRecord(manualId);
  if (!row) return null;
  if (row.source === "BUILTIN") return row.data;
  const custom = row.data.customData;
  return custom && typeof custom === "object" ? (custom as Record<string, unknown>) : null;
}

/** Save edits. Ignored (no change anywhere) when the user may not edit this manual. */
export function writeManualEdits(manualId: string, data: Record<string, unknown> | null) {
  if (typeof window === "undefined") return;
  const slug = slugOf(manualId);
  const row = getManualRecord(slug);
  if (!manualAccessFor(slug).canEdit) return;
  if (isKeptBuiltinSlug(slug)) {
    if (data == null) {
      if (!row) return;
      rowMap().delete(slug);
      changed();
      void deleteOnServer(slug, row);
      return;
    }
    rowMap().set(slug, row ? { ...row, data } : { slug, source: "BUILTIN", visibility: "SHARED", ownerId: null, ownerName: null, version: 0, access: { canEdit: true, canDelete: false, isOwner: false }, data });
  } else {
    if (!row) return;
    const next = { ...row.data };
    if (data == null) delete next.customData;
    else next.customData = data;
    rowMap().set(slug, { ...row, data: next });
  }
  persistCache();
  queueManualSave(slug);
}

/** Every manual id with saved edits this user can change. */
export function manualIdsWithEdits(): string[] {
  if (typeof window === "undefined") return [];
  return [...rowMap().values()]
    .filter((r) => r.access.canEdit && (r.source === "BUILTIN" || r.data.customData))
    .map((r) => `manual-${r.slug}`);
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

/**
 * Tidy-up run on /manuals and after loading: unpin manuals that no longer exist
 * and un-hide built-ins. Never deletes manual content (old browser-only keys are
 * left for the one-time upload).
 */
export function purgeRemovedManualCatalog() {
  if (typeof window === "undefined" || !manualContentReady()) return;
  const validSlugs = new Set([...KEPT_BUILTIN_SLUGS, ...rowMap().keys()] as string[]);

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
}

export function hideManual(slug: string): boolean {
  if (typeof window === "undefined") return false;
  if (isKeptBuiltinSlug(slug)) return false;
  writeManualData(HIDDEN, JSON.stringify(mergeHiddenSlug([...hiddenManualSlugs()], slug)));
  unpinSlug(slug);
  window.dispatchEvent(new Event(EVENT));
  return true;
}

/** Manuals you may delete are deleted; others are only hidden from your catalog. */
export function removeCatalogManual(slug: string): "deleted" | "hidden" | false {
  const row = getManualRecord(slug);
  if (row && row.source === "USER" && row.access.canDelete) return deleteUserManual(slug) ? "deleted" : false;
  return hideManual(slug) ? "hidden" : false;
}

async function deleteOnServer(slug: string, previous: ManualRecord) {
  pendingDeletes.add(slug);
  try {
    const res = await fetch(`/api/manuals/${encodeURIComponent(slug)}`, { method: "DELETE" });
    if (!res.ok && res.status !== 404) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error || `HTTP ${res.status}`);
    }
  } catch (error) {
    rowMap().set(slug, previous); // put it back: the server still has it
    changed(true);
    saveFailed("Not deleted", error instanceof Error ? error.message : "Please try again.");
  } finally {
    pendingDeletes.delete(slug);
  }
}

/** Delete an app-made manual (database row), plus this browser's progress and pins for it. */
export function deleteUserManual(slug: string): boolean {
  if (typeof window === "undefined") return false;
  const row = getManualRecord(slug);
  if (!row || row.source !== "USER" || !row.access.canDelete) return false;
  rowMap().delete(row.slug);
  dirty.delete(row.slug);
  removeScopedRaw(progressStoreKey(`manual-${row.slug}`));
  unpinSlug(row.slug);
  changed();
  void deleteOnServer(row.slug, row);
  return true;
}

/** Change every app-made manual you may edit (e.g. renaming a category). */
export function mapUserManuals(fn: (m: ManualItem) => ManualItem) {
  if (typeof window === "undefined") return;
  for (const row of [...rowMap().values()]) {
    if (row.source !== "USER" || !row.access.canEdit) continue;
    const before = toManualItem(row);
    const after = fn(before);
    if (after === before) continue;
    saveUserManual(after);
  }
}

/** Update an app-made manual you may edit (matched by slug). Creating uses createManual. */
export function saveUserManual(manual: ManualItem): ManualItem {
  const row = getManualRecord(manual.slug);
  const next = { ...manual, id: `manual-${manual.slug}`, chapterCount: manual.chapters.length };
  if (!row || row.source !== "USER" || !row.access.canEdit) return next;
  const { customData } = row.data;
  rowMap().set(row.slug, { ...row, data: { ...next, ...(customData !== undefined && (next as Record<string, unknown>).customData === undefined ? { customData } : {}) } });
  changed();
  queueManualSave(row.slug);
  return next;
}

/**
 * Create a manual in the database. The server sets the owner (you) and checks
 * the visibility: SHARED is admin-only. The slug may change if it is taken.
 */
export async function createManual(manual: ManualItem, visibility: Visibility): Promise<ManualItem> {
  const res = await fetch("/api/manuals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visibility, slug: manual.slug, data: manual }),
  });
  const body = (await res.json().catch(() => null)) as { manual?: ManualRecord; error?: string } | null;
  if (!res.ok || !body?.manual) throw new Error(body?.error || "The manual could not be saved. Please try again.");
  rowMap().set(body.manual.slug, body.manual);
  changed();
  return toManualItem(body.manual);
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
