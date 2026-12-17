import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/** Demo user used when no session (browse-only endpoints). */
export const DEMO_USER_EMAIL = "demo@hearth.study";

/**
 * Acting user id for the signed-in, ACTIVE user only.
 * The old demo-user fallback was removed: every row must belong to the person who made it.
 */
export async function resolveActorUserId(): Promise<string | null> {
  const gate = await requireSessionUser();
  return gate.userId;
}

/** Active session only — rejects anything but status ACTIVE; no demo fallback. */
export async function requireSessionUser() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id || session.user.status !== "ACTIVE") {
    return { ok: false as const, session, userId: null as string | null };
  }
  return { ok: true as const, session, userId: id };
}
