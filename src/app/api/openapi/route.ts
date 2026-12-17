/* API: /api/openapi  — OpenAPI 3.1 JSON for PAGE /api-docs (Swagger UI). Admin only. Spec: src/lib/openapi.ts */

import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/roles";
import { openApiDocument } from "@/lib/openapi";

export async function GET() {
  const gate = await requireAdmin();
  if (!gate.ok) return NextResponse.json({ error: "Admin only." }, { status: 403 });
  return NextResponse.json(openApiDocument, { headers: { "Cache-Control": "no-store" } });
}
