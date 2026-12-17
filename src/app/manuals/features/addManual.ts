/* "Add new manual" form logic — pure, no React/storage. Used by AddManualControl (catalog.tsx).
 * Assertions: addManual.check.ts (node --experimental-strip-types). */

export const MANUAL_TITLE_MAX = 80;

export type NewManualInput = { title: string; coverImage: string };
export type NewManualErrors = Partial<Record<"title" | "coverImage", string>>;
export type ExistingManual = { slug: string; title: string };

/** Same rule as local-storage.slugifyTitle (kept in sync; duplicated so this file stays import-free). */
export function slugifyManualTitle(title: string): string {
  const s = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return s || "manual";
}

/** `base`, or `base-2`, `base-3`… — first slug not in `taken`. */
export function uniqueManualSlug(base: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  if (!set.has(base)) return base;
  let n = 2;
  while (set.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export function findTitleClash(title: string, existing: readonly ExistingManual[]): ExistingManual | undefined {
  const t = title.trim().toLowerCase();
  return t ? existing.find((m) => m.title.trim().toLowerCase() === t) : undefined;
}

export function validateNewManual(input: NewManualInput, existing: readonly ExistingManual[]): NewManualErrors {
  const errors: NewManualErrors = {};
  const title = input.title.trim();
  if (!title) errors.title = "Give the manual a name.";
  else if (title.length > MANUAL_TITLE_MAX) errors.title = `Keep the name under ${MANUAL_TITLE_MAX} characters.`;
  else if (findTitleClash(title, existing)) errors.title = "A manual with this name already exists.";
  const cover = input.coverImage.trim();
  if (cover && !/^https?:\/\/\S+$/i.test(cover)) errors.coverImage = "Use a full http(s):// image URL, or leave it empty.";
  return errors;
}
