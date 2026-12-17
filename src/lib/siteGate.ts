/* ============================================================================
 * HEADING: SHARED — server-side gates for rooms (site flags) and permissions
 * Not a page. Used by: /api/ai/*, /api/life-lab, /api/notes
 * Navbar hiding is cosmetic; these checks are what actually block access.
 * ========================================================================== */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/apiSession";
import { effectivePermissions, isAdminRole, type PermissionKey } from "@/lib/permissions";
import { parseSiteFeatures, type FeatureKey } from "@/lib/prefs";

export async function siteFeatureEnabled(key: FeatureKey) {
  const row = await prisma.siteConfig.findUnique({ where: { id: "site" } }).catch(() => null);
  return parseSiteFeatures(row?.features)[key] !== false;
}

type GateOpts = { feature?: FeatureKey; permission?: PermissionKey };

/**
 * Signed-in ACTIVE user + (optional) room switched on + (optional) permission.
 * Admins bypass room flags so they can test a room before switching it on.
 */
export async function gateUser(opts: GateOpts = {}) {
  const gate = await requireSessionUser();
  if (!gate.ok || !gate.userId) {
    return { ok: false as const, response: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  }
  const user = gate.session!.user;
  const admin = isAdminRole(user.role);
  if (opts.feature && !admin && !(await siteFeatureEnabled(opts.feature))) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "This room is turned off by the admin." }, { status: 403 }),
    };
  }
  if (opts.permission && !effectivePermissions(user)[opts.permission]) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "You don't have permission for this. Ask the admin to enable it for your account." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const, userId: gate.userId, session: gate.session };
}
