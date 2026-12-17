"use client";

/* PAGE: /login/forgot-password — 3 steps: email-or-phone → 6-digit email code → new password.
 * APIs: /api/auth/forgot, /api/auth/verify-code, /api/auth/reset. */

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import { Mail, Phone, ShieldCheck, Loader2 } from "lucide-react";
import { parseIdentifier } from "@/lib/identity";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { AuthShell, Field, Notice, inputClass } from "../AuthShell";

type Step = "email" | "verify" | "password";
const STEPS: { key: Step; label: string }[] = [
  { key: "email", label: "Find account" },
  { key: "verify", label: "Enter code" },
  { key: "password", label: "New password" },
];

const primary =
  "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1C2A26] text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#2D4A43] disabled:cursor-not-allowed disabled:opacity-50";

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

function ForgotForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState<Step>("email");
  const [identifier, setIdentifier] = useState(params.get("email") || "");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [devCode, setDevCode] = useState("");

  const kind = parseIdentifier(identifier)?.kind;
  const stepIndex = STEPS.findIndex((s) => s.key === step);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    if (!parseIdentifier(identifier)) {
      setError("Enter the email or phone number on your account.");
      return;
    }
    setBusy(true);
    try {
      const { ok, data } = await postJson("/api/auth/forgot", { email: identifier.trim() });
      if (!ok) {
        setError(data.error || "Could not send the code.");
        return;
      }
      setSentTo(typeof data.sentTo === "string" ? data.sentTo : "");
      if (typeof data.devCode === "string") {
        setDevCode(data.devCode);
        setCode(data.devCode);
      } else setDevCode("");
      setStep("verify");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { ok, data } = await postJson("/api/auth/verify-code", { email: identifier.trim(), code });
      if (!ok) {
        setError(data.error || "That code didn't work.");
        return;
      }
      setResetToken(data.resetToken || "");
      setStep("password");
    } finally {
      setBusy(false);
    }
  }

  async function saveNewPassword(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    try {
      const { ok, data } = await postJson("/api/auth/reset", { token: resetToken, password, confirmPassword: confirm });
      if (!ok) {
        setError(data.error || "Could not save the new password.");
        return;
      }
      await signOut({ redirect: false });
      router.push("/login?reset=1");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ol className="grid grid-cols-3 gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s.key} className="space-y-1.5">
            <span className={`block h-1.5 rounded-full ${i <= stepIndex ? "bg-[#D97706]" : "bg-[#E7E0D3]"}`} />
            <span className={`block text-[11px] font-semibold ${i === stepIndex ? "text-[#1C2A26]" : "text-[#8A9B95]"}`}>
              {i + 1}. {s.label}
            </span>
          </li>
        ))}
      </ol>

      {step === "email" ? (
        <form onSubmit={sendCode} className="space-y-4" noValidate>
          <p className="text-sm text-[#52635E]">
            Enter the email or phone number on your account. We&apos;ll email a 6-digit code to the address on file.
          </p>
          <Field label="Email or phone number" icon={kind === "phone" ? Phone : Mail}>
            <input
              type="text"
              autoFocus
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com or 98XXXXXXXX"
              className={inputClass}
            />
          </Field>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <button type="submit" disabled={busy || !identifier.trim()} className={primary}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Send code
          </button>
        </form>
      ) : null}

      {step === "verify" ? (
        <form onSubmit={verifyCode} className="space-y-4">
          <Notice tone="info">
            If an account matches, we emailed a code{sentTo ? <> to <b>{sentTo}</b></> : null}. It expires in 15 minutes —
            check spam too.
          </Notice>
          <Field label="6-digit code" icon={ShieldCheck}>
            <input
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="••••••"
              className={`${inputClass} text-center text-lg font-semibold tracking-[0.5em]`}
            />
          </Field>
          {devCode ? (
            <p className="text-xs text-[#52635E]">
              Dev mode (no RESEND_API_KEY): code <span className="font-mono font-semibold text-[#D97706]">{devCode}</span>
            </p>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <button type="submit" disabled={busy || code.length !== 6} className={primary}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Verify code
          </button>
          <div className="flex justify-between text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setCode("");
                setError("");
              }}
              className="text-[#52635E] hover:underline"
            >
              ← Use a different account
            </button>
            <button type="button" disabled={busy} onClick={() => void sendCode()} className="text-[#D97706] hover:underline disabled:opacity-50">
              Resend code
            </button>
          </div>
        </form>
      ) : null}

      {step === "password" ? (
        <form onSubmit={saveNewPassword} className="space-y-4">
          <Field label="New password">
            <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required inputClassName={inputClass} />
          </Field>
          <Field label="Confirm new password">
            <PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="Type it again" required inputClassName={inputClass} />
          </Field>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <button type="submit" disabled={busy || !resetToken} className={primary}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save new password
          </button>
        </form>
      ) : null}
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="We'll email you a code to prove it's you."
      footer={
        <Link href="/login" className="font-semibold text-[#D97706] hover:underline">
          ← Back to sign in
        </Link>
      }
    >
      <Suspense fallback={<p className="text-center text-sm text-[#8A9B95]">Loading…</p>}>
        <ForgotForm />
      </Suspense>
    </AuthShell>
  );
}
