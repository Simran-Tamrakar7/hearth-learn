/* ============================================================================
 * HEADING: SHARED — sign-in identifiers (email · phone · username)
 * Not a page. Used by: src/lib/auth.ts, /api/auth/register, /api/auth/forgot,
 * /api/auth/verify-code, /api/user/profile.
 * Pure helpers here; DB lookup lives in identityDb.ts.
 * ========================================================================== */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Country code added to local numbers typed without one. Override with PHONE_DEFAULT_COUNTRY_CODE. */
export function defaultCountryCode(env: Record<string, string | undefined> = process.env) {
  const raw = (env.PHONE_DEFAULT_COUNTRY_CODE || "977").replace(/\D/g, "");
  return raw || "977";
}

export function isEmail(value: string) {
  return EMAIL_RE.test(value.trim()) && value.trim().length <= 254;
}

/** Real mailbox we can send to (the built-in `admin` username is not one). */
export function isDeliverableEmail(value: string | null | undefined) {
  return Boolean(value && isEmail(value));
}

/**
 * Canonical phone: "+<country><number>", digits only after "+".
 * Accepts spaces, dashes, dots, brackets, a leading 00 or +.
 * A local number (no + / 00) gets the default country code, minus one leading 0.
 * Returns null when it isn't a plausible phone number (7–15 digits).
 */
export function normalizePhone(raw: string, env: Record<string, string | undefined> = process.env): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /[^\d+\s().\-]/.test(trimmed)) return null;
  let digits = trimmed.replace(/[^\d+]/g, "");
  if (digits.indexOf("+") > 0 || (digits.match(/\+/g) || []).length > 1) return null;
  let international = false;
  if (digits.startsWith("+")) {
    international = true;
    digits = digits.slice(1);
  } else if (digits.startsWith("00")) {
    international = true;
    digits = digits.slice(2);
  }
  if (!international) {
    const cc = defaultCountryCode(env);
    digits = cc + digits.replace(/^0/, "");
  }
  if (!/^\d{7,15}$/.test(digits)) return null;
  return `+${digits}`;
}

export type Identifier =
  | { kind: "email"; value: string }
  | { kind: "phone"; value: string }
  | { kind: "username"; value: string };

/** Decide what the user typed in the single "email or phone" box. */
export function parseIdentifier(raw: string, env: Record<string, string | undefined> = process.env): Identifier | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.includes("@")) return isEmail(value) ? { kind: "email", value } : null;
  const phone = normalizePhone(value, env);
  if (phone) return { kind: "phone", value: phone };
  return { kind: "username", value };
}

/** "s****r@gmail.com" — shown after sending a code, never the full address. */
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  if (user.length <= 2) return `${user[0] || ""}*@${domain}`;
  return `${user[0]}${"*".repeat(Math.min(6, user.length - 2))}${user[user.length - 1]}@${domain}`;
}
