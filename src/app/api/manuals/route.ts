/* API: /api/manuals — saved manuals (database is the source of truth).
 * GET            → { manuals: ManualDto[], canEditShared, canCreatePrivate } shared + your private ones.
 *                  Admin: ?scope=all also returns everyone's private manuals.
 * POST {data, visibility?, slug?, legacy?} → create. Owner = you (never from the body).
 *                  visibility SHARED: admin only. PRIVATE: needs Create permission.
 *                  legacy=true: browser upload of an old local manual — returns the
 *                  existing row instead of overwriting when you already own that slug.
 * Rules: src/lib/manualAccess.ts · storage: src/lib/manualStore.ts */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { gateUser } from "@/lib/siteGate";
import { SOURCE, VISIBILITY, canCreateManual, isVisibility, manualDataError } from "@/lib/manualAccess";
import { actorFromSession, findManual, freeSlug, listManuals, migrateUserManualContent, normalizeManualData, slugify, toDto } from "@/lib/manualStore";

export async function GET(req: Request) {
  const gate = await gateUser();
  if (!gate.ok) return gate.response;
  const actor = actorFromSession(gate.session)!;
  // One-time, per user: move manuals saved by the previous version into the Manual table.
  await migrateUserManualContent(actor.id).catch((error) => console.error("manual migration failed", error));
  const all = new URL(req.url).searchParams.get("scope") === "all";
  return NextResponse.json({
    manuals: await listManuals(actor, all),
    canEditShared: actor.isAdmin,
    canCreatePrivate: canCreateManual(actor, VISIBILITY.PRIVATE),
  });
}

export async function POST(req: Request) {
  const gate = await gateUser();
  if (!gate.ok) return gate.response;
  const actor = actorFromSession(gate.session)!;
  const body = await req.json().catch(() => null);
  const visibility = body?.visibility === undefined ? VISIBILITY.PRIVATE : body.visibility;
  if (!isVisibility(visibility)) return NextResponse.json({ error: "visibility must be SHARED or PRIVATE." }, { status: 400 });
  if (!canCreateManual(actor, visibility)) {
    return NextResponse.json(
      { error: visibility === VISIBILITY.SHARED ? "Only the admin can publish shared manuals." : "You don't have permission to create manuals." },
      { status: 403 }
    );
  }
  const data = body?.data;
  const problem = manualDataError(data, { requireChapters: true });
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const wanted = slugify(typeof body.slug === "string" && body.slug ? body.slug : String(data.title));
  if (body.legacy === true) {
    const existing = await findManual(wanted);
    if (existing?.ownerId === actor.id) return NextResponse.json({ manual: toDto(existing, actor), existed: true });
  }
  const slug = await freeSlug(wanted);
  const row = await prisma.manual.create({
    data: {
      id: `manual-${slug}`,
      slug,
      source: SOURCE.USER,
      visibility,
      ownerId: actor.id,
      createdById: actor.id,
      data: JSON.stringify(normalizeManualData(data, slug)),
    },
    include: { owner: { select: { name: true, email: true } } },
  });
  return NextResponse.json({ manual: toDto(row, actor) }, { status: 201 });
}
