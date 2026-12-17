/* API: /api/admin/manuals/migrate — admin-only migration + verification of saved manuals.
 * GET  → dry run for every user: what would be created / skipped / left alone. Writes nothing.
 * POST → run it (idempotent; never deletes or overwrites; old ManualContent rows are kept).
 * Each user is also migrated automatically the first time they open /manuals. */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/roles";
import { migrateUserManualContent } from "@/lib/manualStore";

async function run(dryRun: boolean) {
  const gate = await requireAdmin();
  if (!gate.ok) return NextResponse.json({ error: "Admin only." }, { status: 403 });
  const users = await prisma.manualContent.findMany({ distinct: ["userId"], select: { userId: true } });
  const reports = [];
  for (const { userId } of users) reports.push(await migrateUserManualContent(userId, dryRun));
  const totals = await prisma.manual.groupBy({ by: ["source", "visibility"], _count: { _all: true } });
  return NextResponse.json({ dryRun, reports, manualsInDatabase: totals.map((t) => ({ source: t.source, visibility: t.visibility, count: t._count._all })) });
}

export const GET = () => run(true);
export const POST = () => run(false);
