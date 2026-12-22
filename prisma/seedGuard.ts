/* Safety rules for prisma/seed.ts, which deletes every user, note and trail first.
 * Returns the reason to refuse, or null when seeding is allowed.
 * Allowed only on a local database, outside production, with SEED_CONFIRM=yes. */

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

function isLocalDatabase(url: string) {
  if (url.startsWith("file:")) return true;
  try {
    return LOCAL_HOSTS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function seedRefusal(env: Record<string, string | undefined>): string | null {
  if (env.NODE_ENV === "production" || env.VERCEL) return "this looks like a production environment.";
  const url = env.DATABASE_URL?.trim();
  if (!url) return "DATABASE_URL is not set. Point it at a local database, e.g. file:./dev.db";
  // Never print the URL: it can contain a password.
  if (!isLocalDatabase(url)) return "DATABASE_URL is not a local database (file: or localhost).";
  if (env.SEED_CONFIRM !== "yes") return "seeding DELETES all users, notes and trails. Set SEED_CONFIRM=yes to continue.";
  return null;
}

/** Demo password from SEED_DEMO_PASSWORD (8+ characters); null = the demo account cannot sign in. */
export function seedDemoPassword(env: Record<string, string | undefined>): string | null {
  const set = env.SEED_DEMO_PASSWORD;
  return set && set.length >= 8 ? set : null;
}
