/* ============================================================================
 * HEADING: SHARED — auth secret + seed admin password
 * Not a page. Used by: src/lib/auth.ts, src/proxy.ts
 * Production never falls back to a value written in this repo: a missing
 * NEXTAUTH_SECRET makes sign-in fail closed instead of signing tokens with a
 * public key.
 * ========================================================================== */

const DEV_ONLY_SECRET = "hearth-local-dev-only-secret";
const DEFAULT_SEED_ADMIN_PASSWORD = "admin";

function isProduction(env: Record<string, string | undefined>) {
  return env.NODE_ENV === "production" || Boolean(env.VERCEL);
}

export function authSecret(env: Record<string, string | undefined> = process.env): string | undefined {
  const set = env.NEXTAUTH_SECRET?.trim();
  if (set) return set;
  if (isProduction(env)) {
    console.error("NEXTAUTH_SECRET is not set: sign-in is disabled until it is configured.");
    return undefined;
  }
  return DEV_ONLY_SECRET;
}

/**
 * Password for the single protected `admin` account when it is first created.
 * Owner decision: username `admin`, password `admin` unless SEED_ADMIN_PASSWORD (8+ chars) is set.
 * Change it from Profile after first sign-in where the database persists.
 */
export function seedAdminPassword(env: Record<string, string | undefined> = process.env): string {
  const set = env.SEED_ADMIN_PASSWORD;
  if (set && set.length >= 8) return set;
  return DEFAULT_SEED_ADMIN_PASSWORD;
}
