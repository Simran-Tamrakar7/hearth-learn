/* API: /api/certificates/generate  — used by PAGE /certificates/[id]. Map: src/app/api/page_details-code_routes.md */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveActorUserId } from "@/lib/apiSession";
import { trailProgressStats } from "@/lib/trailProgress";

export async function POST(req: Request) {
  try {
    const { trailId } = await req.json();
    const userId = await resolveActorUserId();

    if (!userId) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    if (!trailId || typeof trailId !== "string") {
      return NextResponse.json({ error: "trailId is required" }, { status: 400 });
    }

    let certificate = await prisma.trailCertificate.findUnique({
      where: { userId_trailId: { userId, trailId } },
      include: { user: true, trail: true },
    });

    if (!certificate) {
      const trail = await prisma.trail.findUnique({
        where: { id: trailId },
        include: { chapters: { select: { id: true } } },
      });
      if (!trail) return NextResponse.json({ error: "Trail not found" }, { status: 404 });
      const done = await prisma.progress.findMany({
        where: { userId, chapterId: { in: trail.chapters.map((c) => c.id) } },
        select: { chapterId: true },
      });
      const stats = trailProgressStats(trail.chapters, done.map((d) => d.chapterId));
      if (stats.totalChapters === 0 || stats.completedCount < stats.totalChapters) {
        return NextResponse.json({ error: "Finish every chapter of this trail to earn its certificate." }, { status: 403 });
      }
      const randomCode = `HEARTH-CERT-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      certificate = await prisma.trailCertificate.create({
        data: { userId, trailId, certificateCode: randomCode },
        include: { user: true, trail: true },
      });
    }

    return NextResponse.json({ certificate });
  } catch (error) {
    console.error("Certificate error:", error);
    return NextResponse.json({ error: "Failed to issue certificate" }, { status: 500 });
  }
}
