/* ============================================================================
 * HEADING: SHARED — all account emails (Resend)
 * Not a page. Used by: /api/auth/register, /api/auth/forgot, /api/auth/reset,
 * /api/auth/change-password, /api/admin/users, src/lib/auth.ts (Google signup).
 * Every email has a plain-text and an HTML body. Without RESEND_API_KEY the
 * message is logged instead of sent. Addresses that aren't real mailboxes
 * (the `admin` username) are skipped.
 * ========================================================================== */

import { prisma } from "@/lib/prisma";
import { isDeliverableEmail } from "@/lib/identity";
import { PERMISSION_LABELS, ROLE_LABELS, isAssignableRole, type Permissions } from "@/lib/permissions";

type SendResult = { sent: boolean; logged?: boolean; skipped?: boolean };

export function appBaseUrl() {
  return (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Branded HTML shell. `paragraphs` are plain text (escaped); `cta` adds one button. */
function renderHtml(opts: { heading: string; paragraphs: string[]; cta?: { label: string; url: string }; code?: string }) {
  const body = opts.paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6">${esc(p)}</p>`).join("");
  const code = opts.code
    ? `<p style="margin:8px 0 18px;font:700 30px/1 ui-monospace,Menlo,monospace;letter-spacing:8px;color:#1C2A26">${esc(opts.code)}</p>`
    : "";
  const cta = opts.cta
    ? `<p style="margin:20px 0 6px"><a href="${esc(opts.cta.url)}" style="background:#1C2A26;color:#FAF7F2;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">${esc(opts.cta.label)}</a></p>`
    : "";
  return `<!DOCTYPE html><html><body style="margin:0;background:#FBF8F3;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1C2A26">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border:1px solid #E7E0D3;border-radius:16px">
<tr><td style="padding:28px 28px 8px"><div style="font:700 18px Georgia,serif;color:#D97706">🔥 Hearth</div></td></tr>
<tr><td style="padding:8px 28px 28px"><h1 style="font:700 22px Georgia,serif;margin:0 0 16px">${esc(opts.heading)}</h1>${body}${code}${cta}</td></tr>
</table>
<p style="font-size:12px;color:#8A9B95;margin:16px 0 0">Hearth study cabin · ${esc(appBaseUrl())}</p>
</td></tr></table></body></html>`;
}

function renderText(opts: { heading: string; paragraphs: string[]; cta?: { label: string; url: string }; code?: string }) {
  return [opts.heading, "", ...opts.paragraphs, opts.code ? `\nCode: ${opts.code}` : "", opts.cta ? `\n${opts.cta.label}: ${opts.cta.url}` : ""]
    .filter((l) => l !== "")
    .join("\n");
}

export async function sendAppEmail(opts: { to: string; subject: string; text: string; html?: string }): Promise<SendResult> {
  if (!isDeliverableEmail(opts.to)) return { sent: false, skipped: true };
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Hearth <noreply@hearth.study>";
  if (key) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: opts.to, subject: opts.subject, text: opts.text, ...(opts.html ? { html: opts.html } : {}) }),
      });
      if (!res.ok) {
        console.error("sendAppEmail failed", await res.text());
        return { sent: false };
      }
      return { sent: true };
    } catch (error) {
      console.error("sendAppEmail error", error);
      return { sent: false };
    }
  }
  console.log(`[hearth-mail] to=${opts.to}\n${opts.subject}\n${opts.text}`);
  return { sent: false, logged: true };
}

function send(to: string, subject: string, content: Parameters<typeof renderHtml>[0]) {
  return sendAppEmail({ to, subject, text: renderText(content), html: renderHtml(content) });
}

/** Fire-and-forget: account emails must never break the request that triggered them. */
export function sendQuietly(p: Promise<unknown>) {
  p.catch((error) => console.error("account email failed", error));
}

// ---- account events -------------------------------------------------------

export function sendSignupReceived(to: string, name?: string | null) {
  return send(to, "We received your Hearth signup", {
    heading: `Thanks${name ? `, ${name}` : ""}! Your request is in.`,
    paragraphs: [
      "Your Hearth account has been created and is waiting for the admin to approve it.",
      "You'll get another email as soon as it's approved. Until then you can't sign in.",
    ],
  });
}

/** Optional heads-up to a real inbox (ADMIN_NOTIFY_EMAIL) — the `admin` username has no mailbox. */
export function notifyAdminNewSignup(user: { email: string; name?: string | null; phone?: string | null }) {
  const to = process.env.ADMIN_NOTIFY_EMAIL?.trim();
  if (!to) return Promise.resolve({ sent: false, skipped: true } as SendResult);
  return send(to, `New Hearth signup: ${user.name || user.email}`, {
    heading: "Someone is waiting for approval",
    paragraphs: [`Name: ${user.name || "—"}`, `Email: ${user.email}`, `Phone: ${user.phone || "—"}`],
    cta: { label: "Review in Admin", url: `${appBaseUrl()}/admin` },
  });
}

export async function notifyUserStatus(email: string, status: "ACTIVE" | "REJECTED") {
  if (status === "ACTIVE") {
    return send(email, "Your Hearth account is approved", {
      heading: "You're in! 🎉",
      paragraphs: ["The admin approved your Hearth account. You can sign in now with your email or phone number."],
      cta: { label: "Sign in", url: `${appBaseUrl()}/login` },
    });
  }
  return send(email, "Your Hearth signup was not approved", {
    heading: "Your signup was not approved",
    paragraphs: ["The admin did not approve your request to join Hearth. If you think this is a mistake, contact the site owner."],
  });
}

export function notifyAccessChanged(email: string, role: string, permissions: Permissions) {
  const enabled = (Object.keys(PERMISSION_LABELS) as (keyof Permissions)[])
    .filter((k) => permissions[k])
    .map((k) => PERMISSION_LABELS[k]);
  return send(email, "Your Hearth access was updated", {
    heading: "Your access was updated",
    paragraphs: [
      `Role: ${isAssignableRole(role) ? ROLE_LABELS[role] : role}`,
      enabled.length ? `You can now: ${enabled.join(", ")}.` : "You have read-only access.",
      "Changes apply the next time you load a page.",
    ],
    cta: { label: "Open Hearth", url: `${appBaseUrl()}/dashboard` },
  });
}

export function sendPasswordResetCode(email: string, code: string) {
  return send(email, `Your Hearth code: ${code}`, {
    heading: "Your password reset code",
    paragraphs: ["Enter this code on the reset page. It expires in 15 minutes.", "If you didn't ask for this, you can ignore this email — your password stays the same."],
    code,
  });
}

export function sendPasswordChanged(email: string) {
  return send(email, "Your Hearth password was changed", {
    heading: "Your password was changed",
    paragraphs: [
      `Your Hearth password was changed on ${new Date().toUTCString()}.`,
      "If this wasn't you, reset your password right away and tell the site owner.",
    ],
    cta: { label: "Reset password", url: `${appBaseUrl()}/login/forgot-password` },
  });
}

export async function purgeExpiredResetTokens() {
  await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}
