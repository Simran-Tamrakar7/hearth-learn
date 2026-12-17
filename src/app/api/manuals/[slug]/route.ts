/* API: /api/manuals/[slug] — one saved manual.
 * GET    → { manual } if you may see it (404 otherwise, so private manuals don't leak).
 * PUT    { data, baseVersion } → save. baseVersion must equal the stored version,
 *        otherwise 409 with the newer copy (stops stale browser data overwriting).
 *        Built-in slug with no row yet: admin creates the official edits (baseVersion 0).
 * DELETE → delete (built-in: admin removes the official edits; the manual itself stays).
 * Rules: src/lib/manualAccess.ts */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { gateUser } from "@/lib/siteGate";
import { SOURCE, VISIBILITY, canEditManual, canDeleteManual, canViewManual, isBuiltinManualSlug, manualDataError } from "@/lib/manualAccess";
import { actorFromSession, findManual, normalizeManualData, toDto } from "@/lib/manualStore";

type Ctx = { params: Promise<{ slug: string }> };
const notFound = () => NextResponse.json({ error: "Manual not found." }, { status: 404 });

export async function GET(_req: Request, ctx: Ctx) {
  const gate = await gateUser();
  if (!gate.ok) return gate.response;
  const actor = actorFromSession(gate.session)!;
  const { slug } = await ctx.params;
  const row = await findManual(slug);
  if (!row || !canViewManual(actor, row)) return notFound();
  return NextResponse.json({ manual: toDto(row, actor) });
}

export async function PUT(req: Request, ctx: Ctx) {
  const gate = await gateUser();
  if (!gate.ok) return gate.response;
  const actor = actorFromSession(gate.session)!;
  const { slug } = await ctx.params;
  const body = await req.json().catch(() => null);
  const baseVersion = Number(body?.baseVersion);
  if (!Number.isInteger(baseVersion) || baseVersion < 0) return NextResponse.json({ error: "baseVersion is required." }, { status: 400 });

  const row = await findManual(slug);
  const builtin = isBuiltinManualSlug(slug);
  if (!row && !builtin) return notFound();
  if (row && !canViewManual(actor, row)) return notFound();
  const ref = row ?? { source: SOURCE.BUILTIN, visibility: VISIBILITY.SHARED, ownerId: null };
  if (!canEditManual(actor, ref)) {
    return NextResponse.json({ error: "You can't change this manual." }, { status: 403 });
  }
  const problem = manualDataError(body?.data, { requireChapters: ref.source === SOURCE.USER });
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const currentVersion = row?.version ?? 0;
  if (baseVersion !== currentVersion) {
    return NextResponse.json(
      { error: "This manual was changed somewhere else. Your last change was not saved — reload the page to get the latest version, then redo it.", manual: row ? toDto(row, actor) : null },
      { status: 409 }
    );
  }
  const data = JSON.stringify(normalizeManualData(body.data, slug));
  const include = { owner: { select: { name: true, email: true } } } as const;
  if (!row) {
    const created = await prisma.manual.create({
      data: { id: `manual-${slug}`, slug, source: SOURCE.BUILTIN, visibility: VISIBILITY.SHARED, ownerId: null, createdById: actor.id, data },
      include,
    });
    return NextResponse.json({ manual: toDto(created, actor) });
  }
  // updateMany with the version in the filter = atomic compare-and-swap.
  const res = await prisma.manual.updateMany({ where: { slug, version: currentVersion }, data: { data, version: currentVersion + 1 } });
  const fresh = await findManual(slug);
  if (res.count === 0) {
    return NextResponse.json({ error: "This manual was changed somewhere else. Your last change was not saved — reload the page to get the latest version, then redo it.", manual: fresh ? toDto(fresh, actor) : null }, { status: 409 });
  }
  return NextResponse.json({ manual: toDto(fresh!, actor) });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const gate = await gateUser();
  if (!gate.ok) return gate.response;
  const actor = actorFromSession(gate.session)!;
  const { slug } = await ctx.params;
  const row = await findManual(slug);
  if (!row || !canViewManual(actor, row)) return notFound();
  const allowed = row.source === SOURCE.BUILTIN ? actor.isAdmin : canDeleteManual(actor, row);
  if (!allowed) return NextResponse.json({ error: "You can't delete this manual." }, { status: 403 });
  await prisma.manual.delete({ where: { slug } });
  return NextResponse.json({ ok: true });
}
