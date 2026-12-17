/* API: /api/manuals/content — per-user manual preferences (hidden manuals, category list).
 * Manuals themselves are saved through /api/manuals (Manual table); the old manual keys
 * here are read-only and only used by the one-time migration.
 * GET  → { items: { [key]: value } }
 * PUT  { key, value }  → save (value is the JSON string the browser stores)
 * DELETE ?key=…        → remove
 * Writing needs at least one content permission (create/edit/delete/merge/reorder);
 * learners without any can still read. Keys: src/lib/manualContent.ts */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { gateUser } from "@/lib/siteGate";
import { effectivePermissions, isAdminRole } from "@/lib/permissions";
import { isSyncedManualKey, isWritablePreferenceKey, MAX_MANUAL_KEYS_PER_USER, MAX_MANUAL_VALUE_BYTES } from "@/lib/manualContent";
import type { Session } from "next-auth";

function canWrite(session: Session | null) {
  const user = session?.user;
  if (!user) return false;
  if (isAdminRole(user.role)) return true;
  const p = effectivePermissions(user);
  return p.canCreate || p.canEdit || p.canDelete || p.canMerge || p.canReorder;
}

const forbidden = () => NextResponse.json({ error: "You do not have permission to change manuals." }, { status: 403 });

export async function GET() {
  const gate = await gateUser();
  if (!gate.ok) return gate.response;
  const rows = await prisma.manualContent.findMany({ where: { userId: gate.userId }, select: { key: true, value: true } });
  return NextResponse.json({ items: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
}

export async function PUT(req: Request) {
  const gate = await gateUser();
  if (!gate.ok) return gate.response;
  if (!canWrite(gate.session)) return forbidden();
  const body = await req.json().catch(() => null);
  const key = body?.key;
  const value = body?.value;
  if (!isSyncedManualKey(key)) return NextResponse.json({ error: "Unknown manual key." }, { status: 400 });
  if (!isWritablePreferenceKey(key)) return NextResponse.json({ error: "Manuals are saved through /api/manuals now." }, { status: 410 });
  if (typeof value !== "string") return NextResponse.json({ error: "value must be a string." }, { status: 400 });
  if (value.length > MAX_MANUAL_VALUE_BYTES) return NextResponse.json({ error: "Manual data is too large." }, { status: 413 });
  try {
    JSON.parse(value);
  } catch {
    return NextResponse.json({ error: "value must be JSON." }, { status: 400 });
  }
  const where = { userId_key: { userId: gate.userId, key } };
  const exists = await prisma.manualContent.findUnique({ where, select: { key: true } });
  if (!exists && (await prisma.manualContent.count({ where: { userId: gate.userId } })) >= MAX_MANUAL_KEYS_PER_USER) {
    return NextResponse.json({ error: "Too many saved manuals." }, { status: 413 });
  }
  await prisma.manualContent.upsert({ where, create: { userId: gate.userId, key, value }, update: { value } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const gate = await gateUser();
  if (!gate.ok) return gate.response;
  if (!canWrite(gate.session)) return forbidden();
  const key = new URL(req.url).searchParams.get("key");
  if (!isSyncedManualKey(key)) return NextResponse.json({ error: "Unknown manual key." }, { status: 400 });
  await prisma.manualContent.deleteMany({ where: { userId: gate.userId, key } });
  return NextResponse.json({ ok: true });
}
