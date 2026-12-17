/* ============================================================================
 * HEADING: SHARED — which manual storage keys are saved to the account
 * Used by: src/app/manuals/features/local-storage.ts (browser) and
 *          src/app/api/manuals/content/route.ts (server).
 * The browser stores these keys in localStorage (scoped per user) and mirrors
 * every write to the ManualContent table, so manuals survive refresh, other
 * devices and cleared browsers.
 * ========================================================================== */

/** User-created manuals (array of ManualItem, chapters included). */
export const USER_MANUALS_KEY = "hearth_user_manuals_v1";
/** Builtin manual slugs the user removed from their catalog. */
export const HIDDEN_MANUALS_KEY = "hearth_hidden_manual_slugs";
/** Category list shown on /manuals. */
export const MANUAL_CATEGORIES_KEY = "hearth_manual_categories";
/** Per-manual edits: title, description, tags, cover, chapters. Suffix = manual id. */
export const MANUAL_EDITS_PREFIX = "hearth_manual_custom_data_";

export const MAX_MANUAL_VALUE_BYTES = 2_000_000;
export const MAX_MANUAL_KEYS_PER_USER = 300;

export function manualEditsKey(manualId: string) {
  return `${MANUAL_EDITS_PREFIX}${manualId}`;
}

/** Keys the browser may still write here. Manuals and their edits go to /api/manuals. */
export function isWritablePreferenceKey(key: string) {
  return key === HIDDEN_MANUALS_KEY || key === MANUAL_CATEGORIES_KEY;
}

export function isSyncedManualKey(key: unknown): key is string {
  if (typeof key !== "string" || key.length > 200) return false;
  if (key === USER_MANUALS_KEY || key === HIDDEN_MANUALS_KEY || key === MANUAL_CATEGORIES_KEY) return true;
  return key.startsWith(MANUAL_EDITS_PREFIX) && /^[A-Za-z0-9_.:-]+$/.test(key.slice(MANUAL_EDITS_PREFIX.length));
}
