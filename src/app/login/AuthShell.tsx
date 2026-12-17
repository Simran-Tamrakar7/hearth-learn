"use client";

/* Shared frame for /login, /login/signup and /login/forgot-password:
 * brand panel on the left (desktop only), form card on the right. */

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Flame, BookOpen, Sparkles, ShieldCheck, AlertCircle, CheckCircle2, Info, Eye, EyeOff } from "lucide-react";

const POINTS = [
  { icon: BookOpen, title: "Manuals by level", text: "Beginner to Pro chapters you can filter." },
  { icon: Sparkles, title: "Daily study habit", text: "Streaks, notes, highlights and quizzes." },
  { icon: ShieldCheck, title: "Your data stays yours", text: "Everything is private to your account." },
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#FBF8F3] text-[#1C2A26] lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden lg:sticky lg:top-0 lg:h-screen lg:flex flex-col justify-between overflow-hidden bg-[#1C2A26] p-12 text-[#FAF7F2]">
        <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#D97706]/25 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-[#D97706]/10 blur-3xl" />
        <Link href="/" className="relative inline-flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FAF7F2]/10 text-[#F59E0B]">
            <Flame className="h-6 w-6" />
          </span>
          <span className="font-serif-display text-2xl font-bold">Hearth</span>
        </Link>
        <div className="relative space-y-8">
          <h2 className="font-serif-display text-4xl font-bold leading-tight">
            A warm cabin for
            <br />
            steady learning.
          </h2>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-4">
                <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FAF7F2]/10 text-[#F59E0B]">
                  <Icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-[#FAF7F2]/70">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-[#FAF7F2]/50">New accounts are approved by the admin before first sign-in.</p>
      </aside>

      <main className="flex min-h-screen items-center justify-center p-4 sm:p-8">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md space-y-6">
          <div className="space-y-2 text-center lg:text-left">
            <Link href="/" className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1C2A26] text-[#D97706] lg:hidden">
              <Flame className="h-6 w-6" />
            </Link>
            <h1 className="font-serif-display text-3xl font-bold">{title}</h1>
            {subtitle ? <p className="text-sm text-[#52635E]">{subtitle}</p> : null}
          </div>
          <div className="rounded-3xl border border-[#E7E0D3] bg-white p-6 shadow-xl shadow-[#1C2A26]/5 sm:p-8">{children}</div>
          {footer ? <div className="text-center text-sm text-[#52635E]">{footer}</div> : null}
        </motion.div>
      </main>
    </div>
  );
}

export function Notice({ tone, children }: { tone: "error" | "success" | "info"; children: React.ReactNode }) {
  const styles = {
    error: "bg-red-50 border-red-200 text-red-700",
    success: "bg-[#EBF3F0] border-[#C5D9D0] text-[#1C2A26]",
    info: "bg-[#FEF7EC] border-[#F6DDB5] text-[#7A4A06]",
  }[tone];
  const Icon = tone === "error" ? AlertCircle : tone === "success" ? CheckCircle2 : Info;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${styles}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export const inputClass =
  "w-full h-12 pl-11 pr-4 text-sm bg-[#FAF7F2] border border-[#E7E0D3] rounded-xl transition focus:outline-none focus:border-[#D97706] focus:bg-white focus:ring-4 focus:ring-[#D97706]/10";

export function Field({
  label,
  hint,
  icon: Icon,
  children,
  aside,
}: {
  label: string;
  hint?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center justify-between text-xs font-semibold text-[#52635E]">
        <span>{label}</span>
        {aside}
      </span>
      <span className="relative block">
        {Icon ? <Icon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A9B95]" /> : null}
        {children}
      </span>
      {hint ? <span className="block text-[11px] text-[#8A9B95]">{hint}</span> : null}
    </label>
  );
}

export function GoogleButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#E7E0D3] bg-white text-sm font-semibold text-[#1C2A26] transition hover:bg-[#FAF7F2]"
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden>
        <path fill="#EA4335" d="M12 10.2v3.6h5.1c-.2 1.2-1.5 3.6-5.1 3.6-3.1 0-5.6-2.5-5.6-5.6S8.9 6.2 12 6.2c1.8 0 3 .7 3.7 1.4l2.5-2.4C16.7 3.7 14.6 2.8 12 2.8 6.9 2.8 2.8 6.9 2.8 12S6.9 21.2 12 21.2c5.3 0 8.8-3.7 8.8-8.9 0-.6 0-1.1-.1-1.6H12z" />
      </svg>
      {label}
    </button>
  );
}

export function Divider() {
  return (
    <div className="relative my-6 flex items-center justify-center">
      <div className="absolute inset-0 flex items-center">
        <div className="w-full border-t border-[#E7E0D3]" />
      </div>
      <span className="relative bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-[#8A9B95]">or</span>
    </div>
  );
}

/** Google button only renders when the provider is configured. */
export function useGoogleEnabled() {
  const [enabled, setEnabled] = React.useState(false);
  React.useEffect(() => {
    fetch("/api/auth/providers")
      .then((r) => r.json())
      .then((p) => setEnabled(Boolean(p?.google)))
      .catch(() => setEnabled(false));
  }, []);
  return enabled;
}

/** 0–4 score + label for the signup strength meter. */
export function passwordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  const label = ["Too short", "Weak", "Okay", "Good", "Strong"][pw.length < 8 ? 0 : Math.max(1, score)];
  return { score: pw.length < 8 ? 0 : Math.max(1, score), label };
}

export function PasswordField({
  value,
  onChange,
  autoComplete,
  placeholder = "••••••••",
  minLength,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  placeholder?: string;
  minLength?: number;
  id?: string;
}) {
  const [show, setShow] = React.useState(false);
  return (
    <>
      <input
        id={id}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        required
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputClass} pr-12`}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#8A9B95] hover:bg-[#F1ECE3] hover:text-[#52635E]"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </>
  );
}
