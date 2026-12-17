/* ============================================================================
 * HEADING: SHARED — who may see / change a manual (pure rules, no DB)
 * Used by: /api/manuals, /api/manuals/[slug], /api/manuals/chapter, migration.
 * Chapters are stored inside their manual, so they always follow these rules.
 * ========================================================================== */

/** Official manuals shipped as code in src/app/manuals/types/<slug>/ (always SHARED). */
export const BUILTIN_MANUAL_SLUGS = ["playwright", "testing-types", "cypress", "hearth-manual", "jmeter", "sql-qa"] as const;

export function isBuiltinManualSlug(slug: string) {
  return (BUILTIN_MANUAL_SLUGS as readonly string[]).includes(slug);
}

export const VISIBILITY = { SHARED: "SHARED", PRIVATE: "PRIVATE" } as const;
export type Visibility = (typeof VISIBILITY)[keyof typeof VISIBILITY];
export const SOURCE = { BUILTIN: "BUILTIN", USER: "USER" } as const;
export type ManualSource = (typeof SOURCE)[keyof typeof SOURCE];

export type Actor = {
  id: string;
  isAdmin: boolean;
  /** Existing per-user permission flags (set by the admin in /admin). */
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

export type ManualRef = { source: string; visibility: string; ownerId: string | null };

export function isVisibility(v: unknown): v is Visibility {
  return v === VISIBILITY.SHARED || v === VISIBILITY.PRIVATE;
}

const isOwner = (actor: Actor, m: ManualRef) => Boolean(m.ownerId) && m.ownerId === actor.id;

/** Shared manuals: everyone signed in. Private: owner, or the admin. */
export function canViewManual(actor: Actor, m: ManualRef) {
  return m.visibility === VISIBILITY.SHARED || isOwner(actor, m) || actor.isAdmin;
}

/** Shared (incl. built-in): admin only. Private: the owner with Edit permission, or the admin. */
export function canEditManual(actor: Actor, m: ManualRef) {
  if (actor.isAdmin) return true;
  if (m.visibility === VISIBILITY.SHARED) return false;
  return isOwner(actor, m) && actor.canEdit;
}

/** Built-in manuals are never deleted. Shared: admin. Private: owner with Delete permission, or admin. */
export function canDeleteManual(actor: Actor, m: ManualRef) {
  if (m.source === SOURCE.BUILTIN) return false;
  if (actor.isAdmin) return true;
  if (m.visibility === VISIBILITY.SHARED) return false;
  return isOwner(actor, m) && actor.canDelete;
}

/** Learners create private manuals (needs Create permission); only the admin creates shared ones. */
export function canCreateManual(actor: Actor, visibility: Visibility) {
  if (visibility === VISIBILITY.SHARED) return actor.isAdmin;
  return actor.isAdmin || actor.canCreate;
}

export type ManualAccess = { canEdit: boolean; canDelete: boolean; isOwner: boolean };

export function manualAccess(actor: Actor, m: ManualRef): ManualAccess {
  return { canEdit: canEditManual(actor, m), canDelete: canDeleteManual(actor, m), isOwner: isOwner(actor, m) };
}

export const MAX_MANUAL_DATA_BYTES = 2_000_000;

/**
 * Validate the manual document sent by the browser. Ownership/visibility fields
 * in the payload are ignored by the API (they come from the session and the row).
 * Returns an error message or null.
 */
export function manualDataError(data: unknown, opts: { requireChapters: boolean }): string | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "Manual data must be an object.";
  const d = data as Record<string, unknown>;
  if (opts.requireChapters) {
    if (typeof d.title !== "string" || !d.title.trim()) return "A manual needs a title.";
    if (!Array.isArray(d.chapters)) return "A manual needs a chapters list.";
  }
  if (d.chapters !== undefined) {
    if (!Array.isArray(d.chapters)) return "chapters must be a list.";
    const ids = new Set<string>();
    for (const ch of d.chapters) {
      const id = (ch as { id?: unknown })?.id;
      if (typeof id !== "string" || !id) return "Every chapter needs an id.";
      if (ids.has(id)) return `Duplicate chapter id: ${id}`;
      ids.add(id);
    }
  }
  if (JSON.stringify(d).length > MAX_MANUAL_DATA_BYTES) return "Manual is too large (2 MB max).";
  return null;
}

/** Strip fields the server owns so a payload can't smuggle ownership/visibility. */
export function cleanManualData(data: Record<string, unknown>) {
  const { visibility: _v, ownerId: _o, ownerName: _n, access: _a, version: _ver, source: _s, ...rest } = data;
  void _v; void _o; void _n; void _a; void _ver; void _s;
  return rest;
}
