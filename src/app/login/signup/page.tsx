"use client";

/* PAGE: /login/signup — request an account (name, email, optional phone, password).
 * Every signup is PENDING until the admin approves it; a confirmation email is sent. */

import React, { useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { Mail, Phone, User as UserIcon, Loader2, MailCheck, ArrowRight } from "lucide-react";
import { isEmail, normalizePhone } from "@/lib/identity";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { AuthShell, Divider, Field, GoogleButton, Notice, inputClass, passwordStrength, useGoogleEnabled } from "../AuthShell";

const BAR = ["bg-[#E7E0D3]", "bg-red-400", "bg-amber-400", "bg-lime-500", "bg-emerald-600"];

export default function SignupPage() {
  const googleEnabled = useGoogleEnabled();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [doneEmail, setDoneEmail] = useState("");

  const strength = passwordStrength(password);
  const phoneOk = !phone.trim() || Boolean(normalizePhone(phone));
  const emailOk = !email || isEmail(email);
  const confirmOk = !confirm || confirm === password;

  function validate() {
    if (!name.trim()) return "Enter your name.";
    if (!isEmail(email)) return "Enter a valid email address — approval and reset codes are sent there.";
    if (!phoneOk) return "Enter a valid phone number, e.g. 98XXXXXXXX or +97798XXXXXXXX.";
    if (password.length < 8) return "Password must be at least 8 characters.";
    if (password !== confirm) return "The two passwords don't match.";
    return "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validate();
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), phone: phone.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not create the account.");
        return;
      }
      setDoneEmail(email.trim().toLowerCase());
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (doneEmail) {
    return (
      <AuthShell title="Request sent" subtitle="One more step — the admin approves new accounts.">
        <div className="space-y-5 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EBF3F0] text-[#2D4A43]">
            <MailCheck className="h-7 w-7" />
          </span>
          <p className="text-sm text-[#52635E]">
            We sent a confirmation to <span className="font-semibold text-[#1C2A26]">{doneEmail}</span>. You&apos;ll get
            another email as soon as the admin approves your account — then sign in with your email
            {phone.trim() ? " or phone number" : ""}.
          </p>
          <Link
            href={`/login?email=${encodeURIComponent(doneEmail)}`}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1C2A26] text-sm font-semibold text-[#FAF7F2] hover:bg-[#2D4A43]"
          >
            Go to sign in <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Takes a minute. The admin approves every new account."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#D97706] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Full name" icon={UserIcon}>
          <input required autoFocus autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={inputClass} />
        </Field>

        <Field label="Email" icon={Mail} hint={emailOk ? "Approval emails and reset codes go here." : <span className="text-red-600">That doesn&apos;t look like an email address.</span>}>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={inputClass} />
        </Field>

        <Field
          label="Phone number"
          aside={<span className="font-normal text-[#8A9B95]">optional</span>}
          icon={Phone}
          hint={phoneOk ? "Lets you sign in with your number too. No country code = Nepal (+977)." : <span className="text-red-600">Enter 7–15 digits, e.g. 98XXXXXXXX.</span>}
        >
          <input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" className={inputClass} />
        </Field>

        <Field label="Password">
          <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required inputClassName={inputClass} />
        </Field>
        {password ? (
          <div className="-mt-2 space-y-1" aria-live="polite">
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((i) => (
                <span key={i} className={`h-1.5 rounded-full ${strength.score >= i ? BAR[strength.score] : BAR[0]}`} />
              ))}
            </div>
            <p className="text-[11px] text-[#8A9B95]">Strength: {strength.label}</p>
          </div>
        ) : null}

        <Field label="Confirm password" hint={confirmOk ? undefined : <span className="text-red-600">Passwords don&apos;t match.</span>}>
          <PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="Type it again" required inputClassName={inputClass} />
        </Field>

        {error ? <Notice tone="error">{error}</Notice> : null}

        <button
          type="submit"
          disabled={busy}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1C2A26] text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#2D4A43] disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {busy ? "Sending request…" : "Request access"}
        </button>
      </form>

      {googleEnabled ? (
        <>
          <Divider />
          <GoogleButton label="Sign up with Google" onClick={() => signIn("google", { callbackUrl: "/dashboard" })} />
        </>
      ) : null}
    </AuthShell>
  );
}
