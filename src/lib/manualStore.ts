/* ============================================================================
 * HEADING: SERVER — saved manuals in the database (Manual table)
 * Used by: /api/manuals, /api/manuals/[slug], /api/admin/manuals/migrate.
 * Access rules: src/lib/manualAccess.ts. Browser cache: features/local-storage.ts.
 * ========================================================================== */

import type { Session } from "next-auth";
import type { Manual } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { effectivePermissions, isAdminRole } from "@/lib/permissions";
import { SOURCE, VISIBILITY, canViewManual, cleanManualData, isBuiltinManualSlug, manualAccess, type Actor } from "@/lib/manualAccess";
import { MANUAL_EDITS_PREFIX, USER_MANUALS_KEY } from "@/lib/manualContent";

export function actorFromSession(session: Session | null): Actor | null {
  const user = session?.user;
  if (!user?.id) return null;
  const p = effectivePermissions(user);
  return { id: user.id, isAdmin: isAdminRole(user.role), canCreate: p.canCreate, canEdit: p.canEdit, canDelete: p.canDelete };
}

export type ManualDto = {
  id: string;
  slug: string;
  source: string;
  visibility: string;
  ownerId: string | null;
  ownerName: string | null;
  version: number;
  updatedAt: string;
  access: ReturnType<typeof manualAccess>;
  data: Record<string, unknown>;
};

type Row = Manual & { owner?: { name: string | null; email: string } | null };

export function toDto(row: Row, actor: Actor): ManualDto {
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(row.data);
  } catch {
    data = {};
  }
  return {
    id: row.id,
    slug: row.slug,
    source: row.source,
    visibility: row.visibility,
    ownerId: row.ownerId,
    ownerName: row.owner ? row.owner.name || row.owner.email : null,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
    access: manualAccess(actor, row),
    data,
  };
}

const withOwner = { owner: { select: { name: true, email: true } } } as const;

/** Shared manuals + the actor's own private ones (+ everyone's private ones for the admin when asked). */
export async function listManuals(actor: Actor, includeOthersPrivate = false) {
  const rows = await prisma.manual.findMany({
    where:
      actor.isAdmin && includeOthersPrivate
        ? {}
        : { OR: [{ visibility: VISIBILITY.SHARED }, { ownerId: actor.id }] },
    include: withOwner,
    orderBy: { createdAt: "desc" },
  });
  return rows.filter((r) => canViewManual(actor, r)).map((r) => toDto(r, actor));
}

export function findManual(slug: string) {
  return prisma.manual.findUnique({ where: { slug }, include: withOwner });
}

export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "manual"
  );
}

/** First free slug: base, base-2, base-3 … (built-in slugs are always taken). */
export async function freeSlug(base: string) {
  const clean = slugify(base);
  for (let n = 1; n < 500; n++) {
    const candidate = n === 1 ? clean : `${clean}-${n}`;
    if (isBuiltinManualSlug(candidate)) continue;
    if (!(await prisma.manual.findUnique({ where: { slug: candidate }, select: { id: true } }))) return candidate;
  }
  return `${clean}-${Date.now().toString(36)}`;
}

/** Make the stored document agree with the row (id/slug) and drop server-owned fields. */
export function normalizeManualData(data: Record<string, unknown>, slug: string) {
  const clean = cleanManualData(data);
  const chapters = Array.isArray(clean.chapters) ? clean.chapters : undefined;
  return { ...clean, id: `manual-${slug}`, slug, ...(chapters ? { chapterCount: chapters.length } : {}) };
}

// ---------------------------------------------------------------------------
// Migration from the per-user key/value store (ManualContent) — non-destructive
// ---------------------------------------------------------------------------

const MIGRATED_MARKER = "hearth_manuals_migrated_v2";

export type MigrationReport = {
  userId: string;
  alreadyMigrated: boolean;
  privateCreated: { from: string; slug: string }[];
  skipped: { slug: string; reason: string }[];
  officialEditsCreated: string[];
  notApplied: { key: string; reason: string }[];
};

/**
 * Turn one user's saved ManualContent into Manual rows:
 *  - user-created manuals → PRIVATE, owned by that user (ownership is known: the row is theirs)
 *  - the admin's edits to built-in manuals → official SHARED edits, if none exist yet
 *  - other users' edits to built-in manuals → left untouched in ManualContent (not applied)
 * Never deletes or overwrites: existing slugs owned by someone else get a new slug,
 * existing rows are skipped. A marker row stops it running twice (so deleted manuals
 * don't come back). `dryRun` reports without writing.
 */
export async function migrateUserManualContent(userId: string, dryRun = false): Promise<MigrationReport> {
  const report: MigrationReport = { userId, alreadyMigrated: false, privateCreated: [], skipped: [], officialEditsCreated: [], notApplied: [] };
  const rows = await prisma.manualContent.findMany({ where: { userId } });
  if (rows.some((r) => r.key === MIGRATED_MARKER)) {
    report.alreadyMigrated = true;
    return report;
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  const isAdmin = isAdminRole(user?.role);
  const byKey = new Map(rows.map((r) => [r.key, r.value]));

  let manuals: Record<string, unknown>[] = [];
  try {
    const parsed = JSON.parse(byKey.get(USER_MANUALS_KEY) || "[]");
    manuals = Array.isArray(parsed) ? parsed : [];
  } catch {
    report.notApplied.push({ key: USER_MANUALS_KEY, reason: "not valid JSON" });
  }

  for (const m of manuals) {
    const fromSlug = typeof m.slug === "string" ? m.slug : "";
    if (!fromSlug || typeof m.title !== "string") {
      report.skipped.push({ slug: fromSlug || "(none)", reason: "missing slug or title" });
      continue;
    }
    const existing = await prisma.manual.findUnique({ where: { slug: fromSlug } });
    if (existing?.ownerId === userId) {
      report.skipped.push({ slug: fromSlug, reason: "already in database" });
      continue;
    }
    const slug = existing || isBuiltinManualSlug(fromSlug) ? await freeSlug(fromSlug) : fromSlug;
    // Fold in the old per-manual overlay (title/tags/category edits) if there is one.
    let overlay: Record<string, unknown> = {};
    try {
      overlay = JSON.parse(byKey.get(`${MANUAL_EDITS_PREFIX}${String(m.id || `manual-${fromSlug}`)}`) || "{}");
    } catch {
      overlay = {};
    }
    const data = normalizeManualData({ ...m, ...pickOverlay(overlay) }, slug);
    report.privateCreated.push({ from: fromSlug, slug });
    if (!dryRun) {
      await prisma.manual.create({
        data: { id: `manual-${slug}`, slug, source: SOURCE.USER, visibility: VISIBILITY.PRIVATE, ownerId: userId, createdById: userId, data: JSON.stringify(data) },
      });
    }
  }

  for (const [key, value] of byKey) {
    if (!key.startsWith(MANUAL_EDITS_PREFIX)) continue;
    const manualId = key.slice(MANUAL_EDITS_PREFIX.length);
    const slug = manualId.replace(/^manual-/, "");
    if (!isBuiltinManualSlug(slug)) continue; // user-manual overlays were folded in above
    if (!isAdmin) {
      report.notApplied.push({ key, reason: "a learner's personal edit to an official manual (kept, not applied)" });
      continue;
    }
    if (await prisma.manual.findUnique({ where: { slug }, select: { id: true } })) {
      report.skipped.push({ slug, reason: "official edits already exist" });
      continue;
    }
    report.officialEditsCreated.push(slug);
    if (!dryRun) {
      await prisma.manual.create({
        data: { id: `manual-${slug}`, slug, source: SOURCE.BUILTIN, visibility: VISIBILITY.SHARED, ownerId: null, createdById: userId, data: value },
      });
    }
  }

  if (!dryRun) {
    await prisma.manualContent.create({
      data: { userId, key: MIGRATED_MARKER, value: JSON.stringify({ at: new Date().toISOString(), ...report }) },
    });
  }
  return report;
}

function pickOverlay(o: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const k of ["title", "description", "category", "tags", "coverImage", "estimatedTime", "allowedBlockTypes"]) {
    if (o[k] !== undefined && o[k] !== null && o[k] !== "") out[k] = o[k];
  }
  return out;
}
